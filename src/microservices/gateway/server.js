require("dotenv").config();

const app = require("./app");
const appConfig = require("../../config/app.config");

const server = app.listen(appConfig.port, "127.0.0.1", () => {
  console.log(`API gateway and website ready at http://localhost:${appConfig.port}`);
});

server.on("error", (error) => {
  console.error("API gateway failed to listen:", error.message);
  process.exit(1);
});
