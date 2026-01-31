const winston = require('winston');
const fluentLogger = require('fluent-logger');

const fluentTransport = fluentLogger.createFluentSender('js_app', {
  host: 'fluent-bit',
  port: 24224,
  timeout: 3.0,
  reconnectInterval: 600000,
});

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  transports: [new winston.transports.Console()],
});

// Перехватываем логи и отправляем в Fluent Bit
const originalLog = logger.log.bind(logger);
logger.log = function(level, message, ...meta) {
  // Вызываем оригинальный метод
  const result = originalLog(level, message, ...meta);

  // Отправляем в Fluent Bit
  const logData = {
    level: level,
    message: message,
    meta: meta.length > 0 ? meta[0] : {},
    timestamp: new Date().toISOString(),
  };

  fluentTransport.emit('winston', logData);

  return result;
};

module.exports = logger;
