// Compatibility export: the public HTTP app is the API gateway.
// Domain APIs run in independent microservice processes.
module.exports = require("./microservices/gateway/app");
