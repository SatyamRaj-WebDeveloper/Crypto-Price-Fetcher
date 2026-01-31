const express = require('express');
const { runCryptoBot } = require('./uiPathService'); 
const app = express();

app.use(express.json());

app.post('/api/getPrice', async (req, res) => {
    const { cryptoName } = req.body; 
    
    try {
        const price = await runCryptoBot(cryptoName); 
        
        res.json({ success: true, price: price });
    } catch (error) {
        res.status(500).json({ success: false, error: "Bot failed to fetch price" });
    }
});

app.listen(5000, () => console.log("Server running on port 5000"));