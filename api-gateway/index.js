const express = require('express');
const axios = require('axios');
const app = express();

// CORS Middleware for simplicity
app.use((req, res, next) => {
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization");
    res.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    if (req.method === 'OPTIONS') return res.sendStatus(200);
    next();
});

app.use(express.json());
const ORDER_SERVICE = process.env.ORDER_SERVICE_URL;

app.get('/', (req, res) => res.send("API Gateway Running"));

app.post('/orders', async (req, res) => {
    try {
        // Retry logic for Order Service connection
        const response = await axios.post(`${ORDER_SERVICE}/create`, req.body);
        res.json(response.data);
    } catch (err) {
        console.error("Connection Error:", err.message);
        res.status(500).json({ error: "Order Service not ready yet. Please try again." });
    }
});

const PORT = 3000;
app.listen(PORT, () => console.log(`Gateway running on port ${PORT}`));