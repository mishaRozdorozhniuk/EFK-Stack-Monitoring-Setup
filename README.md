# EFK Stack Monitoring Setup

This project demonstrates how to set up an EFK (Elasticsearch, Fluent Bit, Kibana) stack for centralized logging of a Node.js application running in Docker.

## 📋 Table of Contents

- [Overview](#overview)
- [Architecture](#architecture)
- [Prerequisites](#prerequisites)
- [Project Structure](#project-structure)
- [Setup Instructions](#setup-instructions)
- [Configuration Details](#configuration-details)
- [Verification](#verification)
- [Usage](#usage)

## 🎯 Overview

This project implements a complete logging solution using:
- **Elasticsearch 7.17.16** - Log storage and search engine
- **Kibana 7.17.16** - Web interface for log visualization
- **Fluent Bit 2.2** - Lightweight log collector and forwarder
- **Node.js Application** - Express app that sends logs to the EFK stack

## 🏗️ Architecture

```
┌─────────────┐
│  Node.js    │
│  App        │──┐
└─────────────┘  │
                 │ (Forward Protocol)
                 ▼
         ┌───────────────┐
         │  Fluent Bit   │
         │  (Collector)  │
         └───────────────┘
                 │
                 │ (HTTP API)
                 ▼
         ┌───────────────┐
         │ Elasticsearch │
         │  (Storage)    │
         └───────────────┘
                 ▲
                 │ (Reads data)
                 │
         ┌───────────────┐
         │    Kibana     │
         │  (Web UI)     │
         └───────────────┘
```

**Data Flow:**
1. Node.js app generates logs using Winston logger
2. Logs are sent to Fluent Bit via Forward protocol (port 24224)
3. Fluent Bit forwards logs to Elasticsearch (port 9200)
4. Kibana reads from Elasticsearch and displays logs in web interface (port 5601)

## 📦 Prerequisites

- Docker and Docker Compose installed
- Git (to clone the repository)
- Basic knowledge of Docker and logging concepts

## 📁 Project Structure

```
Monitoring-2/
├── docker-compose.yml      # EFK stack orchestration
├── Dockerfile              # Node.js app container definition
├── package.json            # Node.js dependencies
├── index.js                # Express application entry point
├── logger.js               # Winston logger with Fluent Bit integration
├── fluentd/
│   └── conf/
│       └── fluent-bit.conf # Fluent Bit configuration
└── img/                    # Documentation images
    ├── create-index-patterns-1.png
    ├── success-lets-create-index-2.png
    ├── index-create-name-3.png
    ├── node-js-index-created-successfuly-4.png
    ├── open-discovery-to-see-all-logs-5.png
    ├── add-more-logs-6.png
    └── kibana-data-view.png
```

## 🚀 Setup Instructions

### Step 1: Build Docker Image for Node.js App

The Node.js application Docker image is defined in `Dockerfile`:

```dockerfile
FROM node:18-alpine

WORKDIR /app

COPY package.json ./

RUN npm install

COPY index.js logger.js ./

EXPOSE 10000

CMD ["node", "index.js"]
```

Build the image:
```bash
docker-compose build nodejs-app
```

Or build manually:
```bash
docker build -t monitoring-2-nodejs-app .
```

### Step 2: Prepare Docker Compose File

The `docker-compose.yml` file defines the entire EFK stack:

```yaml
services:
  elasticsearch:
    image: docker.elastic.co/elasticsearch/elasticsearch:7.17.16
    container_name: elasticsearch
    environment:
      - discovery.type=single-node
      - xpack.security.enabled=false
      - ES_JAVA_OPTS=-Xms512m -Xmx512m
    ports:
      - '9200:9200'
    volumes:
      - elasticsearch_data:/usr/share/elasticsearch/data
    networks:
      - efk

  kibana:
    image: docker.elastic.co/kibana/kibana:7.17.16
    container_name: kibana
    ports:
      - '5601:5601'
    environment:
      - ELASTICSEARCH_HOSTS=http://elasticsearch:9200
    depends_on:
      - elasticsearch
    networks:
      - efk

  fluent-bit:
    image: fluent/fluent-bit:2.2
    container_name: fluent-bit
    volumes:
      - ./fluentd/conf/fluent-bit.conf:/fluent-bit/etc/fluent-bit.conf
      - /var/lib/docker/containers:/var/lib/docker/containers:ro
      - /var/run/docker.sock:/var/run/docker.sock
    depends_on:
      - elasticsearch
    networks:
      - efk

  nodejs-app:
    build: .
    container_name: nodejs-app
    ports:
      - '10000:10000'
    depends_on:
      - fluent-bit
    networks:
      - efk

volumes:
  elasticsearch_data:

networks:
  efk:
    driver: bridge
```

### Step 3: Run EFK Stack

Start all services:
```bash
docker-compose up -d
```

Verify all containers are running:
```bash
docker-compose ps
```

Expected output:
```
NAME            IMAGE                                                   STATUS
elasticsearch   docker.elastic.co/elasticsearch/elasticsearch:7.17.16   Up
kibana          docker.elastic.co/kibana/kibana:7.17.16                 Up
fluent-bit      fluent/fluent-bit:2.2                                   Up
nodejs-app      monitoring-2-nodejs-app                                 Up
```

### Step 4: Configure Node.js App to Send Logs

The Node.js application is already configured to send logs to Fluent Bit. Here's how it works:

**logger.js** - Winston logger with Fluent Bit integration:

```javascript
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

// Intercept logs and send to Fluent Bit
const originalLog = logger.log.bind(logger);
logger.log = function(level, message, ...meta) {
  const result = originalLog(level, message, ...meta);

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
```

**index.js** - Express application:

```javascript
const express = require('express');
const logger = require('./logger');

const app = express();
const PORT = process.env.PORT || 10000;

app.get('/', (req, res) => {
  logger.info('Home route accessed', { path: req.path });
  res.send('Home route accessed, Hello from NodeJS!');
});

app.get('/error', (req, res) => {
  logger.error('An error occurred with NodeJS!', { path: req.path });
  res.status(500).send('An error occured!');
});

app.listen(PORT, '0.0.0.0', () => {
  logger.info(`Server is running on port ${PORT}`);
});
```

## ⚙️ Configuration Details

### Fluent Bit Configuration

The Fluent Bit configuration is located in `fluentd/conf/fluent-bit.conf`:

```ini
[SERVICE]
    Flush        1
    Log_Level    info

[INPUT]
    Name          forward
    Listen        0.0.0.0
    Port          24224

[OUTPUT]
    Name          es
    Match         *
    Host          elasticsearch
    Port          9200
    Index         nodejs-logs
    Logstash_Format On
    Logstash_Prefix nodejs
    Logstash_DateFormat %Y.%m.%d
    Retry_Limit    6
```

**Key Configuration Points:**
- **Input**: Listens on port 24224 for Forward protocol messages
- **Output**: Sends logs to Elasticsearch with Logstash format
- **Index Pattern**: Creates daily indices like `nodejs-2026.01.31`

### Package Dependencies

**package.json**:
```json
{
  "name": "node-efk-logger",
  "version": "1.0.0",
  "description": "Node JS APP for EFK!",
  "main": "index.js",
  "scripts": {
    "start": "node index.js"
  },
  "dependencies": {
    "express": "^4.18.4",
    "winston": "^3.8.2",
    "fluent-logger": "^3.1.1"
  },
  "author": "Roman Tarasenko"
}
```

## ✅ Verification

### 1. Check Elasticsearch

Verify Elasticsearch is running:
```bash
curl http://localhost:9200
```

Check indices:
```bash
curl 'http://localhost:9200/_cat/indices?v'
```

### 2. Generate Test Logs

Send requests to the Node.js app:
```bash
# Generate info logs
curl http://localhost:10000/

# Generate error logs
curl http://localhost:10000/error
```

### 3. Verify Logs in Elasticsearch

Check logs in Elasticsearch:
```bash
curl 'http://localhost:9200/nodejs-2026.01.31/_search?pretty'
```

### 4. View Logs in Kibana

1. Open Kibana in your browser: `http://localhost:5601`

2. **Create Index Pattern:**
   - Navigate to **Stack Management** → **Index Patterns**
   - Click **Create index pattern**

   ![Create Index Pattern](img/create-index-patterns-1.png)

3. **Enter Index Pattern Name:**
   - Enter: `nodejs-*`
   - Click **Next step**

   ![Index Pattern Name](img/index-create-name-3.png)

4. **Verify Index Created:**

   ![Index Created Successfully](img/node-js-index-created-successfuly-4.png)

5. **View Logs in Discover:**
   - Navigate to **Discover** from the left menu
   - Select the `nodejs-*` index pattern

   ![Open Discovery](img/open-discovery-to-see-all-logs-5.png)

7. **Generate More Logs:**
   - Send more requests to see logs appear in real-time

   ![Add More Logs](img/add-more-logs-6.png)

## 📊 Usage

### Access Points

- **Node.js App**: `http://localhost:10000`
- **Elasticsearch API**: `http://localhost:9200`
- **Kibana UI**: `http://localhost:5601`

### Common Commands

**Start services:**
```bash
docker-compose up -d
```

**Stop services:**
```bash
docker-compose down
```

**View logs:**
```bash
docker-compose logs -f nodejs-app
docker-compose logs -f fluent-bit
```

**Rebuild after code changes:**
```bash
docker-compose up -d --build nodejs-app
```

**Generate test logs:**
```bash
# Generate multiple logs
for i in {1..10}; do
  curl http://localhost:10000/
  curl http://localhost:10000/error
  sleep 1
done
```

### Query Logs via Elasticsearch API

**Get all logs:**
```bash
curl 'http://localhost:9200/nodejs-2026.01.31/_search?pretty'
```

**Filter by log level:**
```bash
curl 'http://localhost:9200/nodejs-2026.01.31/_search?pretty' \
  -H 'Content-Type: application/json' \
  -d '{
    "query": {
      "match": {
        "level": "error"
      }
    }
  }'
```

**Get log statistics:**
```bash
curl 'http://localhost:9200/nodejs-2026.01.31/_search?pretty' \
  -H 'Content-Type: application/json' \
  -d '{
    "size": 0,
    "aggs": {
      "by_level": {
        "terms": {
          "field": "level.keyword"
        }
      }
    }
  }'
```
## 📝 Notes

- **Version Compatibility**: This setup uses compatible versions:
  - Elasticsearch 7.17.16
  - Kibana 7.17.16
  - Fluent Bit 2.2

- **Index Naming**: Logs are stored in daily indices following the pattern `nodejs-YYYY.MM.DD`

- **Security**: X-Pack security is disabled for simplicity. Enable it for production use.

- **Resource Usage**: Elasticsearch is configured with 512MB heap. Adjust based on your needs.

## 📄 License

This project is part of a DevOps training course.

## 👤 Author

Roman Tarasenko

---

**Repository**: [GitLab - Monitoring-2](https://gitlab.com/dan-it/groups/devops_soft/-/tree/main/Monitoring-2?ref_type=heads)
