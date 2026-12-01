// controllers/orders.controller.js
// ✅ FIXED: Changed from '../config/database' to '../config/db'
const pool = require('../config/db');  // Your database file is db.js, not database.js

async function updateCatalogInventory(action, productId, quantity) {
  const catalogPort = Number.parseInt(process.env.CATALOG_SERVICE_PORT || "3102", 10);
  const response = await fetch(`http://127.0.0.1:${catalogPort}/internal/inventory/${action}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-internal-service-token": process.env.SERVICE_INTERNAL_TOKEN || "",
    },
    body: JSON.stringify({ product_id: productId, quantity }),
    signal: AbortSignal.timeout(5000),
  });

  let payload = {};
  try {
    payload = await response.json();
  } catch (error) {
    payload = {};
  }
  if (!response.ok) {
    const failure = new Error(payload.message || `Catalog inventory service returned ${response.status}`);
    failure.status = response.status;
    throw failure;
  }
  return payload;
}

async function releaseReservedInventory(reservations) {
  for (const reservation of [...reservations].reverse()) {
    try {
      await updateCatalogInventory("release", reservation.productId, reservation.quantity);
    } catch (error) {
      console.error("Inventory compensation failed:", reservation.productId, error.message);
    }
  }
}

class OrdersController {
  // Get all orders (Admin)
  async getAllOrders(req, res) {
    try {
      const result = await pool.query(`
        SELECT id, order_id, user_id, customer_name, mobile, 
               address_line1, address_line2, city, state, pin_code,
               payment_method, total_amount, order_date, status, 
               created_at, updated_at
        FROM public.orders
        ORDER BY order_date DESC
      `);
      res.json(result.rows);
    } catch (error) {
      console.error('Error in getAllOrders:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Get order by ID with items
  async getOrderById(req, res) {
    try {
      const { orderId } = req.params;

      // Get order details
      const orderResult = await pool.query(`
        SELECT * FROM public.orders WHERE order_id = $1
      `, [orderId]);

      if (orderResult.rows.length === 0) {
        return res.status(404).json({ message: 'Order not found' });
      }

      const orderRecord = orderResult.rows[0];
      const requesterRole = String(req.user?.role || "").trim().toLowerCase();
      const requesterId = String(req.user?.id || "").trim();
      const ownerId = String(orderRecord.user_id || "").trim();
      const isAdmin = requesterRole === "admin";

      if (!isAdmin && (!ownerId || ownerId !== requesterId)) {
        return res.status(403).json({ message: "You are not allowed to view this order" });
      }

      // Get order items
      const itemsResult = await pool.query(`
        SELECT id, product_id, product_name, quantity, 
               unit_price, total_price
        FROM public.order_items 
        WHERE order_id = $1
      `, [orderId]);

      // Combine order with items
      const orderWithItems = {
        ...orderRecord,
        items: itemsResult.rows.map(item => ({
          id: item.id,
          product_id: item.product_id,
          product_name: item.product_name,
          quantity: item.quantity,
          unit_price: item.unit_price,
          total_price: item.total_price
        }))
      };

      res.json(orderWithItems);
    } catch (error) {
      console.error('Error in getOrderById:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Get user orders
  async getUserOrders(req, res) {
    try {
      const { userId } = req.params;
      const normalizedUserId = String(userId || "").trim();
      const requesterRole = String(req.user?.role || "").trim().toLowerCase();
      const requesterId = String(req.user?.id || "").trim();
      const isAdmin = requesterRole === "admin";

      if (!normalizedUserId || normalizedUserId === "undefined" || normalizedUserId === "null") {
        if (!isAdmin) {
          return res.status(403).json({ message: "User id is required" });
        }
      } else if (!isAdmin && requesterId !== normalizedUserId) {
        return res.status(403).json({ message: "You are not allowed to view these orders" });
      }

      const targetUserId = normalizedUserId || requesterId;
      const result = await pool.query(
        `SELECT * FROM public.orders WHERE user_id = $1 ORDER BY order_date DESC`,
        [targetUserId]
      );
      res.json(result.rows);
    } catch (error) {
      console.error('Error in getUserOrders:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Create new order
  async createOrder(req, res) {
    const reservations = [];
    let client;
    let transactionStarted = false;
    try {
      const {
        order_id,
        customer_name,
        mobile,
        address_line1,
        address_line2,
        city,
        state,
        pin_code,
        payment_method,
        total_amount,
        items
      } = req.body;

      if (!String(order_id || "").trim()) {
        return res.status(400).json({ message: "order_id is required" });
      }
      if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ message: "At least one order item is required" });
      }

      const normalizedItems = items.map((item) => {
        const productId = Number(item?.product_id);
        const itemQuantity = Number(item?.quantity);
        const unitPrice = Number(item?.price ?? item?.unit_price);
        if (!Number.isInteger(productId) || productId <= 0 ||
            !Number.isInteger(itemQuantity) || itemQuantity <= 0 ||
            !Number.isFinite(unitPrice) || unitPrice < 0) {
          const invalid = new Error("Each order item needs a valid product, positive whole quantity, and price");
          invalid.status = 400;
          throw invalid;
        }
        return {
          productId,
          quantity: itemQuantity,
          unitPrice,
          name: String(item?.name || item?.product_name || "Product"),
        };
      });

      // Inventory belongs to Catalog, so Orders reserves through its private API.
      for (const item of normalizedItems) {
        await updateCatalogInventory("reserve", item.productId, item.quantity);
        reservations.push({ productId: item.productId, quantity: item.quantity });
      }

      client = await pool.connect();
      await client.query('BEGIN');
      transactionStarted = true;

      // Insert order
      const orderQuery = `
        INSERT INTO public.orders (
            order_id, user_id, customer_name, mobile, address_line1, 
            address_line2, city, state, pin_code, payment_method, 
            total_amount, status, order_date, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        RETURNING *
      `;

      const orderValues = [
        order_id,
        req.user?.id || null,
        customer_name,
        mobile,
        address_line1,
        address_line2 || '',
        city,
        state,
        pin_code,
        payment_method,
        total_amount,
        'confirmed'
      ];

      const orderResult = await client.query(orderQuery, orderValues);

      // Insert order items
      const itemQuery = `
        INSERT INTO public.order_items (
            order_id, product_id, product_name, quantity, unit_price, total_price, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP)
      `;

      for (const item of normalizedItems) {
        await client.query(itemQuery, [
          order_id,
          item.productId,
          item.name,
          item.quantity,
          item.unitPrice,
          item.unitPrice * item.quantity
        ]);
      }

      await client.query('COMMIT');
      transactionStarted = false;

      res.status(201).json({
        message: 'Order created successfully',
        order: orderResult.rows[0]
      });
    } catch (error) {
      if (transactionStarted && client) {
        try {
          await client.query('ROLLBACK');
        } catch (rollbackError) {
          console.error('Order rollback failed:', rollbackError.message);
        }
      }
      await releaseReservedInventory(reservations);
      console.error('Error in createOrder:', error);
      res.status(error.status || 500).json({ message: 'Error creating order', error: error.message });
    } finally {
      if (client) client.release();
    }
  }

  // Update order status
  async updateOrderStatus(req, res) {
    try {
      const { orderId } = req.params;
      const { status } = req.body;

      // Validate status
      const validStatuses = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];
      if (!validStatuses.includes(status)) {
        return res.status(400).json({ error: 'Invalid status value' });
      }

      const result = await pool.query(`
        UPDATE public.orders 
        SET status = $1, updated_at = CURRENT_TIMESTAMP
        WHERE order_id = $2
        RETURNING *
      `, [status, orderId]);

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Order not found' });
      }

      res.json(result.rows[0]);
    } catch (error) {
      console.error('Error in updateOrderStatus:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // List all orders (alias for getAllOrders)
  async listOrders(req, res) {
    const queryUserId = String(req.query?.userId || "").trim();
    if (queryUserId && queryUserId !== "undefined" && queryUserId !== "null") {
      req.params.userId = queryUserId;
      return this.getUserOrders(req, res);
    }

    return this.getAllOrders(req, res);
  }

  // Get orders by user (alias for getUserOrders)
  async getOrdersByUser(req, res) {
    return this.getUserOrders(req, res);
  }
}

module.exports = new OrdersController();
