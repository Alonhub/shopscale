const express = require('express');
const http = require('http');
const { Server } = require("socket.io");
const { createClient } = require("redis");
const { createAdapter } = require("@socket.io/redis-adapter");
const amqp = require('amqplib');

const app = express();
const server = http.createServer(app);

// Retry Logic Function
async function connectWithRetry(client, name) {
    let retries = 50;
    while (retries > 0) {
        try {
            await client.connect();
            console.log(`✅ ${name} Connected!`);
            return;
        } catch (err) {
            console.log(`⏳ ${name} not ready... retrying in 2s (${retries} left)`);
            retries -= 1;
            await new Promise(res => setTimeout(res, 2000));
        }
    }
    console.error(`❌ Could not connect to ${name} after multiple attempts.`);
    process.exit(1);
}

async function start() {
    // Setup Redis
    const pubClient = createClient({ url: `redis://${process.env.REDIS_HOST}:6379` });
    const subClient = pubClient.duplicate();

    //CONNECT
    await connectWithRetry(pubClient, "Redis Pub");
    await connectWithRetry(subClient, "Redis Sub");

    const io = new Server(server, {
        adapter: createAdapter(pubClient, subClient),
        cors: { origin: "*" } 
    });

    io.on('connection', (socket) => console.log(`Client connected: ${socket.id}`));

    // RabbitMQ 
    let channel;
    try {
        const conn = await amqp.connect(process.env.RABBITMQ_URL);
        channel = await conn.createChannel();
        await channel.assertQueue('orders');
        
        channel.consume('orders', (msg) => {
            if (msg) {
                const order = JSON.parse(msg.content.toString());
                console.log(`Broadcasting order: ${order.id}`);
                io.emit('order_update', { message: `Order ${order.id} confirmed!` });
                channel.ack(msg);
            }
        });
        console.log("✅ RabbitMQ Connected!");
    } catch (e) {
        console.log("⚠️ RabbitMQ not ready yet (Notifications might be delayed)");
    }

    server.listen(3002, () => console.log('Notification Service running on 3002'));
}

start();