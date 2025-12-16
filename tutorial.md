Tutorial: Scaling Server-Side Notifications with Redis & WebSockets
Author: [Your Name] Project: ShopScale Microservices Topic: Distributed Real-Time Notifications using Redis Pub/Sub

1. Introduction
In modern microservices architectures, users expect real-time feedback (e.g., "Order Confirmed" or "Item Shipped"). The standard solution is WebSockets.

The Problem
WebSockets are stateful. If a user connects to Server Instance A, their connection lives in the memory of that specific server. If an event occurs on Server Instance B (e.g., an Order Service processing a payment), Instance B has no way to send a message to the user because the user's socket connection is on Instance A.

As we scale our Notification Service to multiple replicas (containers) behind a Load Balancer, this problem breaks our application.

The Solution
We implement a Redis Pub/Sub Adapter.

All Notification Service instances connect to a shared Redis cluster.

When any instance needs to notify a user, it publishes a message to Redis.

Redis broadcasts this message to all Notification Service instances.

The specific instance holding the user's active connection receives the signal and pushes the data down the WebSocket.

2. Architecture Overview
Components
Nginx (Load Balancer): Distributes incoming WebSocket connections.

Notification Service (Node.js): Manages the socket.io connections.

Redis: Acts as the "Event Bus" bridging the isolated service instances.

RabbitMQ: Triggers the initial notification from external services (Order Service).



3. Implementation Steps
Step 1: Dependencies
We use the @socket.io/redis-adapter package. This creates the bridge between the node process and the Redis store.

Bash

npm install socket.io redis @socket.io/redis-adapter
Step 2: Configuring the Server (notification-service/index.js)
We must create two Redis clients: one for Publishing and one for Subscribing.

JavaScript

const { createClient } = require("redis");
const { createAdapter } = require("@socket.io/redis-adapter");
const { Server } = require("socket.io");

// 1. Setup Redis Clients
const pubClient = createClient({ url: `redis://${process.env.REDIS_HOST}:6379` });
const subClient = pubClient.duplicate();

async function startServer() {
    await Promise.all([pubClient.connect(), subClient.connect()]);

    // 2. Link Socket.io to Redis
    const io = new Server(httpServer, {
        adapter: createAdapter(pubClient, subClient), // <--- The Magic Line
        cors: { origin: "*" }
    });

    io.on('connection', (socket) => {
        console.log(`User connected on PID: ${process.pid}`);
    });
}
Step 3: Handling the Event
When an event comes in (e.g., from RabbitMQ), we simply emit it. Redis handles the routing automatically.

JavaScript

// We don't need to know which server the user is on.
// We just emit to the "room" or globally.
io.emit('order_update', { 
    message: `Order ${orderId} confirmed!`,
    server_pid: process.pid 
});
Step 4: Configuring Nginx (Load Balancer)
WebSockets require an HTTP handshake before upgrading to a TCP connection. We must configure Nginx to support this upgrade mechanism.

File: nginx/nginx.conf

Nginx

location /socket.io/ {
    proxy_pass http://notification-service:3002;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
}
4. Running the Example
This project is containerized. To run the scalability demo:

Clone the Repository:

Bash

git clone https://github.com/YOUR_USER/shopscale-tutorial.git
cd shopscale-tutorial
Start the Infrastructure:

Bash

docker-compose up --build
Access the Dashboard: Open http://localhost:80 (or simply index.html inside the client folder).

5. Verifying Scalability
To prove that notifications work across distributed instances, we can scale the Notification Service up to 3 containers.

Scale Up: In a new terminal, run:

Bash

docker-compose up -d --scale notification-service=3
Observe Logs: Run docker-compose logs -f notification-service. You will see 3 distinct servers running (e.g., 3 different PIDs).

Test:

Click "Buy Item" on the frontend.

The Order Service publishes to RabbitMQ.

One random Notification Service instance picks up the message.

It broadcasts via Redis.

Your browser receives the notification regardless of which instance holds your connection.

6. Conclusion
By decoupling the application state (the socket connection) from the application logic (the event processing) using Redis, we achieved horizontal scalability.

Before: Notification Service was a Single Point of Failure (SPOF).

After: We can run 100+ instances of Notification Service. Redis ensures every user receives their message instantly.

Source Code: https://github.com/Alonhub/shopscale/commit/26d4c17d262791a84c10cf78f532566105e8546e