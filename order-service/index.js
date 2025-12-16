const express = require('express');
const amqp = require('amqplib');
const app = express();
app.use(express.json());

let channel;

// RETRY LOGIC START 
async function connectRabbitMQ() {
    let retries = 20;
    while (retries > 0) {
        try {
            const connection = await amqp.connect(process.env.RABBITMQ_URL);
            channel = await connection.createChannel();
            await channel.assertQueue('orders');
            console.log("✅ [Order Service] Connected to RabbitMQ!");
            return;
        } catch (e) {
            console.log(`⏳ [Order Service] RabbitMQ not ready... retrying in 5s (${retries} left)`);
            retries -= 1;
            await new Promise(res => setTimeout(res, 5000));
        }
    }
    console.error("❌ [Order Service] Failed to connect to RabbitMQ.");
}
// RETRY LOGIC END

// Start connection immediately
connectRabbitMQ();

app.post('/create', (req, res) => {
    const order = req.body;
    order.id = Math.floor(Math.random() * 1000);
    
    console.log(`[Order Service] Order Created: ${order.id}`);

    // Publish Event ONLY if channel exists
    if(channel) {
        channel.sendToQueue('orders', Buffer.from(JSON.stringify(order)));
        console.log(`[Order Service] ✉️ Event Published for Order ${order.id}`);
    } else {
        console.error(`[Order Service] ⚠️ Cannot publish event - RabbitMQ not connected`);
    }

    res.json({ status: 'Order Placed', orderId: order.id });
});

app.listen(3001, () => console.log('Order Service on 3001'));