
function errorHandler(err, req, res, next) {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({
      message: "Invalid JSON request body"
    });
  }

  const status =
    Number.isInteger(err.statusCode) &&
    err.statusCode >= 400 &&
    err.statusCode <= 599
      ? err.statusCode
      : 500;

  if (status >= 500) {
    console.error("Server error:", err);
  }

  return res.status(status).json({
    message:
      status >= 500
        ? "Internal server error"
        : err.message
  });
}

module.exports = errorHandler;
