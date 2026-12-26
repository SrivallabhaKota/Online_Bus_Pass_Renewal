const app = require('../server/server');

module.exports = async (req, res) => {
  await app.ensureReady();
  return app(req, res);
};
