import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import QRCode from 'qrcode';

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// In a real app, you would use process.env.MONGODB_URI
// We're setting up the structure to be easily pluggable with MongoDB Atlas.
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/traceveda';

/* 
// Uncomment this block when MongoDB Atlas string is available
mongoose.connect(MONGODB_URI, { useNewUrlParser: true, useUnifiedTopology: true })
  .then(() => console.log('Connected to MongoDB Atlas'))
  .catch(err => console.error('MongoDB connection error:', err));
*/

// --- MOCK DATABASE (In-Memory for Hackathon ease if MongoDB isn't running) ---
let products = [];
let orders = [];
let users = [
  { username: 'farmer', role: 'farmer', password: 'password123' },
  { username: 'manufacturer', role: 'manufacturer', password: 'password123' },
  { username: 'consumer', role: 'consumer', password: 'password123' }
];

// --- ROUTES ---

// 1. Authentication (Mock)
app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  const user = users.find(u => u.username === username && u.password === password);
  if (user) {
    res.json({ success: true, role: user.role, username: user.username });
  } else {
    res.status(401).json({ success: false, message: 'Invalid credentials' });
  }
});

// 2. Farmer: Add Product
app.post('/api/products/farmer', async (req, res) => {
  try {
    const { name, details, location, farmerName } = req.body;
    const productId = 'PROD-' + Date.now();
    
    // Generate QR Code for this product ID
    const qrCodeDataURL = await QRCode.toDataURL(productId);
    
    const newProduct = {
      productId,
      name,
      details,
      farmerDetails: {
        name: farmerName,
        location: location // e.g. { lat: 12.97, lng: 77.59 }
      },
      status: 'With Farmer',
      qrCode: qrCodeDataURL,
      manufacturerDetails: null,
      isVerifiedByAI: false,
      consumerQR: null
    };
    
    products.push(newProduct);
    res.json({ success: true, product: newProduct });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// 3. Get All Products (For Marketplace/Orders)
app.get('/api/products', (req, res) => {
  res.json({ success: true, products });
});

// 4. Get Product by ID (For scanning)
app.get('/api/products/:id', (req, res) => {
  const product = products.find(p => p.productId === req.params.id);
  if (product) {
    res.json({ success: true, product });
  } else {
    res.status(404).json({ success: false, message: 'Product not found' });
  }
});

// 5. Manufacturer: Verify Product via Mock AI
app.post('/api/products/verify', (req, res) => {
  const { productId, scannedImageData } = req.body;
  
  // MOCK AI LOGIC:
  // In reality, you'd send `scannedImageData` to a Python ML model here.
  // For the hackathon, we randomly determine it's authentic or simulate a 99% success rate.
  const isAuthentic = Math.random() > 0.05; // 95% chance of authentic
  
  const productIndex = products.findIndex(p => p.productId === productId);
  if (productIndex !== -1) {
    products[productIndex].isVerifiedByAI = isAuthentic;
    res.json({ 
      success: true, 
      isAuthentic,
      message: isAuthentic ? 'Product verified successfully by AI.' : 'AI Alert: Product might be fake or tampered.'
    });
  } else {
    res.status(404).json({ success: false, message: 'Product not found' });
  }
});

// 6. Manufacturer: Update Product (Packaged) & Generate Final QR
app.post('/api/products/manufacturer', async (req, res) => {
  const { productId, manufacturerName, packagingDetails } = req.body;
  
  const productIndex = products.findIndex(p => p.productId === productId);
  if (productIndex !== -1) {
    // Generate final QR Code for consumer
    const consumerFinalId = 'CONS-' + productId;
    const consumerQR = await QRCode.toDataURL(consumerFinalId);
    
    products[productIndex].status = 'Packaged by Manufacturer';
    products[productIndex].manufacturerDetails = {
      name: manufacturerName,
      packagingDetails
    };
    products[productIndex].consumerQR = consumerQR;
    products[productIndex].consumerFinalId = consumerFinalId; // To allow consumer to scan this
    
    res.json({ success: true, product: products[productIndex] });
  } else {
    res.status(404).json({ success: false, message: 'Product not found' });
  }
});

// 7. Consumer: Scan Final QR
app.get('/api/products/consumer/:finalId', (req, res) => {
  const product = products.find(p => p.consumerFinalId === req.params.finalId);
  if (product) {
    res.json({ success: true, product });
  } else {
    res.status(404).json({ success: false, message: 'Product not found' });
  }
});

// 8. Place Order
app.post('/api/orders', (req, res) => {
  const { productId, orderedBy, role } = req.body;
  const order = { orderId: 'ORD-' + Date.now(), productId, orderedBy, role, status: 'Pending' };
  orders.push(order);
  res.json({ success: true, order });
});

// 9. Reviews & Feedback
app.post('/api/reviews', (req, res) => {
  const { productId, reportedBy, issue, imageData } = req.body;
  // Store feedback logic here
  res.json({ success: true, message: 'Feedback submitted successfully. Our AI team will review the reported image.' });
});

app.listen(PORT, () => {
  console.log(`TraceVeda backend running on http://localhost:${PORT}`);
});
