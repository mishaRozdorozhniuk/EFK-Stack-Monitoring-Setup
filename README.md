# EFK Stack Monitoring Setup

This project demonstrates how to set up an EFK (Elasticsearch, Fluent Bit, Kibana) stack for centralized logging of a Node.js application running in Docker.

## 🎯 Overview

This project implements a complete logging solution using:
- **Elasticsearch 7.17.16** - Log storage and search engine
- **Kibana 7.17.16** - Web interface for log visualization
- **Fluent Bit 2.2** - Lightweight log collector and forwarder
- **Node.js Application** - Express app that generates logs (logs are collected by Docker logging driver)

## 🏗️ Architecture

```
┌─────────────┐
│  Node.js    │
│  App        │──┐ (stdout/stderr)
└─────────────┘  │
                 │
         ┌───────▼────────┐
         │ Docker Logging │
         │ Driver (fluentd)│
         └───────┬────────┘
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
1. Node.js app generates logs using Winston logger and writes them to stdout/stderr (Console transport)
2. Docker logging driver (fluentd) intercepts container logs and sends them to Fluent Bit via Forward protocol (port 24224)
3. Fluent Bit forwards logs to Elasticsearch (port 9200)
4. Kibana reads from Elasticsearch and displays logs in web interface (port 5601)

## 🚀 Setup Instructions

### Step 1: Prepare Docker Compose File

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
    ports:
      - '24224:24224'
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
    logging:
      driver: fluentd
      options:
        fluentd-address: 127.0.0.1:24224
        tag: "nodejs-app"
    networks:
      - efk

volumes:
  elasticsearch_data:

networks:
  efk:
    driver: bridge
```

### Step 2: Run EFK Stack

Start all services:
```bash
docker-compose up -d
```

Verify all containers are running:
```bash
docker-compose ps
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
- **Input**: Listens on port 24224 for Forward protocol messages (receives logs from Docker logging driver)
- **Output**: Sends logs to Elasticsearch with Logstash format
- **Index Pattern**: Creates daily indices like `nodejs-2026.01.31`

### Docker Logging Driver Configuration

The `nodejs-app` container uses Docker's fluentd logging driver to automatically collect logs:

```yaml
logging:
  driver: fluentd
  options:
    fluentd-address: 127.0.0.1:24224
    tag: "nodejs-app"
```

This configuration ensures that:
- All stdout/stderr output from the container is captured
- Logs are automatically forwarded to Fluent Bit via Forward protocol
- No application-level log forwarding code is needed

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

## 📝 Notes

- **Version Compatibility**: This setup uses compatible versions:
  - Elasticsearch 7.17.16
  - Kibana 7.17.16
  - Fluent Bit 2.2

- **Index Naming**: Logs are stored in daily indices following the pattern `nodejs-YYYY.MM.DD`

- **Logging Method**: Logs are collected by Docker logging driver, not sent directly from the application. The application only writes to stdout/stderr.

- **Security**: X-Pack security is disabled for simplicity. Enable it for production use.

- **Resource Usage**: Elasticsearch is configured with 512MB heap. Adjust based on your needs.

## 👤 Author

Mykhailo Rozdorozhniuk

---

**Repository**: [GitLab - Monitoring-2](https://gitlab.com/dan-it/groups/devops_soft/-/tree/main/Monitoring-2?ref_type=heads)
