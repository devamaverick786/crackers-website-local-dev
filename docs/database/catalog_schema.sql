-- Catalog service schema. Existing table names and columns are preserved.
CREATE TABLE IF NOT EXISTS public.categories (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.hero_slides (
    id SERIAL PRIMARY KEY,
    title VARCHAR(255),
    subtitle VARCHAR(255),
    image VARCHAR(500),
    button_text VARCHAR(100),
    status BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS public.products (
    id SERIAL PRIMARY KEY,
    name VARCHAR(200) NOT NULL,
    original_price INTEGER NOT NULL,
    offer_price INTEGER NOT NULL,
    discount INTEGER NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 0,
    image_url TEXT NOT NULL,
    category_id INTEGER REFERENCES public.categories(id),
    category_name VARCHAR(255),
    is_best_selling BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    video_url TEXT
);
