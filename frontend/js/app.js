// --- Local Storage Database (No Backend Required) ---
const DB_KEY = 'traceveda_db';
function initDB() {
  if (!localStorage.getItem(DB_KEY)) {
    localStorage.setItem(DB_KEY, JSON.stringify({
      products: [],
      orders: [],
      reviews: [],
      users: [
        { username: 'farmer', role: 'farmer', password: 'password123' },
        { username: 'manufacturer', role: 'manufacturer', password: 'password123' },
        { username: 'consumer', role: 'consumer', password: 'password123' }
      ]
    }));
  } else {
    // Migrate existing DB if it doesn't have reviews
    const db = JSON.parse(localStorage.getItem(DB_KEY));
    if (!db.reviews) {
      db.reviews = [];
      localStorage.setItem(DB_KEY, JSON.stringify(db));
    }
  }
}
initDB();

function getDB() { return JSON.parse(localStorage.getItem(DB_KEY)); }
function saveDB(data) { localStorage.setItem(DB_KEY, JSON.stringify(data)); }

// --- Configuration & Globals ---
let currentUser = null;
let currentCheckoutProduct = null;
let html5QrcodeScanner = null;

// DOM Elements
const views = document.querySelectorAll('.view');
const nav = document.getElementById('main-nav');
const userWelcome = document.getElementById('user-welcome');
const alertBox = document.getElementById('alert-box');

// Utility: Show Alert
function showAlert(message, type = 'success') {
  alertBox.textContent = message;
  alertBox.className = `alert alert-${type}`;
  alertBox.style.display = 'block';
  setTimeout(() => {
    alertBox.style.display = 'none';
  }, 5000);
}

// Utility: Switch Views
function showView(viewId) {
  views.forEach(v => v.classList.remove('active'));
  document.getElementById(`view-${viewId}`).classList.add('active');
  
  // Clean up all background classes
  document.body.classList.remove('login-bg', 'home-bg', 'dashboard-bg');

  // Handle background images and nav
  if (viewId === 'login') {
    document.body.classList.add('login-bg');
    nav.style.display = 'none';
  } else {
    if (viewId === 'home') {
      document.body.classList.add('home-bg');
    } else if (['farmer', 'manufacturer', 'consumer'].includes(viewId)) {
      document.body.classList.add('dashboard-bg');
    }
    
    nav.style.display = 'block';
    const roleText = currentUser.role ? `(${currentUser.role})` : '';
    userWelcome.textContent = `Hello, ${currentUser.username} ${roleText}`;
  }
}

// Utility: Generate QR Code locally
function generateQRCode(elementId, value) {
  const qr = new QRious({
    element: document.getElementById(elementId),
    value: value,
    size: 200
  });
  return qr.toDataURL(); // We don't necessarily need to return, but good for saving
}

// Login
document.getElementById('login-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const username = document.getElementById('username').value;
  const password = document.getElementById('password').value;

  if (username && password) {
    currentUser = { username: username, role: null };
    showView('home');
    showAlert(`Welcome, ${currentUser.username}! Please select your role.`);
  } else {
    showAlert('Please enter username and password', 'error');
  }
});

// Logout
document.getElementById('logout-btn').addEventListener('click', () => {
  currentUser = null;
  showView('login');
});

// Farmer: Geolocation
document.getElementById('btn-get-location').addEventListener('click', () => {
  const statusSpan = document.getElementById('f-location-status');
  statusSpan.textContent = 'Locating...';
  
  if (!navigator.geolocation) {
    statusSpan.textContent = 'Geolocation is not supported by your browser';
  } else {
    navigator.geolocation.getCurrentPosition((position) => {
      const lat = position.coords.latitude.toFixed(4);
      const lon = position.coords.longitude.toFixed(4);
      statusSpan.textContent = `Coordinates: ${lat}, ${lon}`;
      statusSpan.dataset.lat = lat;
      statusSpan.dataset.lon = lon;
    }, () => {
      statusSpan.textContent = 'Unable to retrieve your location';
    });
  }
});

// Utility: Compress Image
function compressImage(file, callback) {
  if (!file) return callback(null);
  const reader = new FileReader();
  reader.readAsDataURL(file);
  reader.onload = event => {
    const img = new Image();
    img.src = event.target.result;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const MAX_WIDTH = 400;
      const scaleSize = MAX_WIDTH / img.width;
      canvas.width = MAX_WIDTH;
      canvas.height = img.height * scaleSize;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      callback(canvas.toDataURL('image/jpeg', 0.8));
    }
  };
}

// Utility: AI Image Comparison (MSE Algorithm)
function compareImages(base64Image1, base64Image2, callback) {
  if (!base64Image1 || !base64Image2) return callback(100);
  
  const img1 = new Image();
  const img2 = new Image();
  
  let loaded = 0;
  const onLoad = () => {
    loaded++;
    if (loaded === 2) {
      const canvas1 = document.createElement('canvas');
      const canvas2 = document.createElement('canvas');
      const ctx1 = canvas1.getContext('2d');
      const ctx2 = canvas2.getContext('2d');
      
      canvas1.width = canvas2.width = 100;
      canvas1.height = canvas2.height = 100;
      
      ctx1.drawImage(img1, 0, 0, 100, 100);
      ctx2.drawImage(img2, 0, 0, 100, 100);
      
      const data1 = ctx1.getImageData(0, 0, 100, 100).data;
      const data2 = ctx2.getImageData(0, 0, 100, 100).data;
      
      let diff = 0;
      for (let i = 0; i < data1.length; i += 4) {
        const rDiff = data1[i] - data2[i];
        const gDiff = data1[i+1] - data2[i+1];
        const bDiff = data1[i+2] - data2[i+2];
        diff += (rDiff*rDiff + gDiff*gDiff + bDiff*bDiff) / 3;
      }
      
      const maxDiff = 255 * 255 * (data1.length / 4);
      const diffPercentage = (diff / maxDiff) * 100;
      callback(diffPercentage);
    }
  };
  
  img1.onload = onLoad;
  img2.onload = onLoad;
  img1.src = base64Image1;
  img2.src = base64Image2;
}

// Farmer: Add Product
document.getElementById('farmer-product-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = document.getElementById('f-prod-name').value;
  const price = document.getElementById('f-prod-price').value;
  const details = document.getElementById('f-prod-details').value;
  const statusSpan = document.getElementById('f-location-status');
  const location = statusSpan.dataset.lat ? `${statusSpan.dataset.lat}, ${statusSpan.dataset.lon}` : 'Unknown Location';
  const fileInput = document.getElementById('f-prod-photo').files[0];
  
  compressImage(fileInput, (base64Image) => {
    const db = getDB();
    const productId = 'PROD-' + Date.now();
    
    const newProduct = {
      productId,
      name,
      price,
      details,
      photoData: base64Image,
      farmerDetails: {
        name: currentUser.username,
        location: location
      },
      status: 'With Farmer',
      manufacturerDetails: null,
      isVerifiedByAI: false,
      consumerFinalId: null
    };
    
    db.products.push(newProduct);
    saveDB(db);
    
    showAlert('Product added successfully!');
    document.getElementById('farmer-qr-result').style.display = 'block';
    
    document.getElementById('farmer-qr-result').innerHTML = `
      <h4>Generated QR Code</h4>
      <canvas id="canvas-farmer-qr"></canvas>
      <p style="font-size: 0.8rem;">Save or print this QR to attach to your harvest.</p>
    `;
    
    const qrPayload = `TraceVeda Product\nID: ${productId}\nName: ${name}\nPrice: ₹${price}\nLocation: ${location}\nDetails: ${details}\n\n[Scan this QR inside the TraceVeda App to view the Photo and AI Verification!]`;
    generateQRCode('canvas-farmer-qr', qrPayload);
    
    document.getElementById('farmer-product-form').reset();
    statusSpan.textContent = '';
    loadMarketplaceData(); // Refresh list
  });
});

// Dashboard Logic
window.app = {
  selectRole: (role) => {
    currentUser.role = role;
    showView(role);
    if (role === 'farmer') app.showFarmerTab('add');
    if (role === 'manufacturer') app.showManufacturerTab('verify');
    if (role === 'consumer') app.showConsumerTab('verify');
  },

  showFarmerTab: (tabId) => {
    document.getElementById('far-tab-add').style.display = 'none';
    document.getElementById('far-tab-my-products').style.display = 'none';
    document.getElementById('far-tab-orders').style.display = 'none';
    document.getElementById(`far-tab-${tabId}`).style.display = 'block';
    if (tabId === 'my-products') loadFarmerProducts();
    if (tabId === 'orders') loadFarmerOrders();
  },

  showManufacturerTab: (tabId) => {
    document.getElementById('man-tab-verify').style.display = 'none';
    document.getElementById('man-tab-packaging').style.display = 'none';
    document.getElementById('man-tab-orders').style.display = 'none';
    document.getElementById('man-tab-my-orders').style.display = 'none';
    document.getElementById(`man-tab-${tabId}`).style.display = 'block';
    if (tabId === 'orders') loadMarketplaceData();
    if (tabId === 'my-orders') loadMyOrders();
  },

  showConsumerTab: (tabId) => {
    document.getElementById('con-tab-verify').style.display = 'none';
    document.getElementById('con-tab-orders').style.display = 'none';
    document.getElementById('con-tab-my-orders').style.display = 'none';
    document.getElementById(`con-tab-${tabId}`).style.display = 'block';
    if (tabId === 'orders') loadMarketplaceData();
    if (tabId === 'my-orders') loadMyOrders();
  },

  submitReport: (prefix) => {
    const textEl = document.getElementById(`${prefix}-report-text`);
    const photoEl = document.getElementById(`${prefix}-report-photo`);
    
    if (!textEl.value) {
      showAlert('Please describe the issue before submitting.', 'error');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const db = getDB();
    db.reviews.push({
      role: currentUser.role,
      username: currentUser.username,
      issue: textEl.value,
      date: new Date().toLocaleString()
    });
    saveDB(db);

    textEl.value = '';
    if(photoEl) photoEl.value = '';

    showAlert('Feedback submitted successfully. Our AI team will review it.', 'success');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  },

  openCheckout: (productId) => {
    const db = getDB();
    currentCheckoutProduct = db.products.find(p => p.productId === productId);
    
    if (!currentCheckoutProduct) {
      showAlert('Product not found', 'error');
      return;
    }
    
    document.getElementById('chk-name').textContent = currentCheckoutProduct.name;
    document.getElementById('chk-id').textContent = currentCheckoutProduct.productId;
    document.getElementById('chk-price').textContent = '₹' + (currentCheckoutProduct.price || '0');
    
    const sellerName = currentCheckoutProduct.status === 'With Farmer' ? currentCheckoutProduct.farmerDetails.name : currentCheckoutProduct.manufacturerDetails.name;
    document.getElementById('chk-seller').textContent = sellerName;
    document.getElementById('chk-details').textContent = currentCheckoutProduct.details;
    
    const imgEl = document.getElementById('chk-photo');
    if (currentCheckoutProduct.photoData) {
      imgEl.src = currentCheckoutProduct.photoData;
      imgEl.style.display = 'block';
    } else {
      imgEl.style.display = 'none';
    }
    
    document.getElementById('chk-qty').value = 1;
    document.getElementById('chk-payment').value = 'upi';
    app.updateCheckoutTotal();
    
    document.getElementById('checkout-form').style.display = 'block';
    document.getElementById('checkout-success').style.display = 'none';
    
    showView('checkout');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  },

  goToMyOrders: () => {
    currentCheckoutProduct = null;
    showView(currentUser.role);
    if (currentUser.role === 'manufacturer') {
      app.showManufacturerTab('my-orders');
    } else if (currentUser.role === 'consumer') {
      app.showConsumerTab('my-orders');
    }
  },

  cancelCheckout: () => {
    currentCheckoutProduct = null;
    showView(currentUser.role);
  },

  updateCheckoutTotal: () => {
    if (!currentCheckoutProduct) return;
    const qty = parseInt(document.getElementById('chk-qty').value) || 1;
    const price = parseFloat(currentCheckoutProduct.price) || 0;
    const total = qty * price;
    document.getElementById('chk-total').textContent = '₹' + total.toFixed(2);
  },

  searchMarketplace: (rolePrefix) => {
    const searchInput = document.getElementById(`${rolePrefix}-search-input`);
    const searchTerm = searchInput ? searchInput.value.toLowerCase() : '';
    const db = getDB();
    
    // Filter by name
    const filteredProducts = db.products.filter(p => p.name.toLowerCase().includes(searchTerm));
    
    const list = document.getElementById(`${rolePrefix}-marketplace-list`);
    if (!list) return;
    list.innerHTML = '';
    
    let hasResults = false;
    filteredProducts.forEach(p => {
      const imgHtml = p.photoData ? `<img src="${p.photoData}" style="max-width:100%; border-radius:8px; margin-bottom:10px;">` : '';
      const html = `
        <div class="product-item">
          ${imgHtml}
          <h3>${p.name}</h3>
          <p style="font-size: 0.9rem; color: #6b7280;">ID: ${p.productId}</p>
          <p><strong>Price:</strong> <span style="color:var(--secondary-color); font-weight:bold;">₹${p.price || 'N/A'}</span></p>
          <p><strong>Farmer:</strong> ${p.farmerDetails.name}</p>
          <p><strong>Status:</strong> <span style="color:var(--primary-color)">${p.status}</span></p>
          <button class="btn-primary" style="margin-top: 10px;" onclick="app.openCheckout('${p.productId}')">Order Now</button>
        </div>
      `;
      
      if (rolePrefix === 'man' && p.status === 'With Farmer') {
        list.innerHTML += html;
        hasResults = true;
      } else if (rolePrefix === 'con' && p.status === 'Packaged by Manufacturer') {
        list.innerHTML += html;
        hasResults = true;
      }
    });
    
    if (!hasResults) {
      list.innerHTML = '<p>No products found matching your search.</p>';
    }
  }
};

// Marketplace (Fetch all products from LocalStorage)
function loadMarketplaceData() {
  if (currentUser.role === 'manufacturer') {
    app.searchMarketplace('man');
  } else if (currentUser.role === 'consumer') {
    app.searchMarketplace('con');
  }
}

function loadFarmerOrders() {
  const db = getDB();
  const myProductIds = db.products.filter(p => p.farmerDetails.name === currentUser.username).map(p => p.productId);
  const myOrders = db.orders.filter(o => myProductIds.includes(o.productId));
  
  const list = document.getElementById('farmer-orders-list');
  if (!list) return;
  list.innerHTML = '';
  
  if (myOrders.length === 0) {
    list.innerHTML = '<p>No orders yet.</p>';
    return;
  }
  
  myOrders.forEach(o => {
    list.innerHTML += `
      <div class="product-item" style="margin-bottom: 10px;">
        <p><strong>Order ID:</strong> ${o.orderId}</p>
        <p><strong>Product ID:</strong> ${o.productId}</p>
        <p><strong>Ordered By:</strong> ${o.orderedBy} (${o.role})</p>
        <p><strong>Quantity:</strong> ${o.quantity || 1}</p>
        <p><strong>Total Paid:</strong> ${o.totalAmount || 'N/A'} via ${o.paymentMode ? o.paymentMode.toUpperCase() : 'N/A'}</p>
        <p><strong>Status:</strong> <span style="color:var(--secondary-color); font-weight:bold;">${o.status}</span></p>
      </div>
    `;
  });
}

function loadMyOrders() {
  const db = getDB();
  const myOrders = db.orders.filter(o => o.orderedBy === currentUser.username && o.role === currentUser.role);
  
  let listId = currentUser.role === 'manufacturer' ? 'man-my-orders-list' : 'con-my-orders-list';
  const list = document.getElementById(listId);
  if (!list) return;
  list.innerHTML = '';
  
  if (myOrders.length === 0) {
    list.innerHTML = '<p>You haven\'t placed any orders yet.</p>';
    return;
  }
  
  myOrders.forEach(o => {
    const product = db.products.find(p => p.productId === o.productId);
    const productName = product ? product.name : 'Unknown Product';
    
    list.innerHTML += `
      <div class="product-item" style="margin-bottom: 10px;">
        <h3>${productName}</h3>
        <p><strong>Order ID:</strong> ${o.orderId}</p>
        <p><strong>Quantity:</strong> ${o.quantity || 1}</p>
        <p><strong>Total Paid:</strong> ${o.totalAmount || 'N/A'} via ${o.paymentMode ? o.paymentMode.toUpperCase() : 'N/A'}</p>
        <p><strong>Status:</strong> <span style="color:var(--primary-color); font-weight:bold;">${o.status}</span></p>
      </div>
    `;
  });
}

function loadFarmerProducts() {
  const db = getDB();
  const myProducts = db.products.filter(p => p.farmerDetails.name === currentUser.username);
  
  const list = document.getElementById('farmer-my-products-list');
  if (!list) return;
  list.innerHTML = '';
  
  if (myProducts.length === 0) {
    list.innerHTML = '<p>No products added yet.</p>';
    return;
  }
  
  myProducts.forEach(p => {
    const imgHtml = p.photoData ? `<img src="${p.photoData}" style="max-width:100%; border-radius:8px; margin-bottom:10px;">` : '';
    list.innerHTML += `
      <div class="product-item">
        ${imgHtml}
        <h3>${p.name}</h3>
        <p style="font-size: 0.9rem; color: #6b7280;">ID: ${p.productId}</p>
        <p><strong>Price:</strong> <span style="color:var(--secondary-color); font-weight:bold;">₹${p.price || 'N/A'}</span></p>
        <p><strong>Details:</strong> ${p.details}</p>
        <p><strong>Location:</strong> ${p.farmerDetails.location}</p>
        <p><strong>Status:</strong> <span style="color:var(--primary-color); font-weight:bold;">${p.status}</span></p>
      </div>
    `;
  });
}

// QR Code Scanning (Shared Logic)
function startScanner(containerId, callback) {
  const container = document.getElementById(containerId);
  container.style.display = 'block';
  
  if (html5QrcodeScanner) {
    html5QrcodeScanner.clear();
  }
  
  html5QrcodeScanner = new Html5QrcodeScanner(
    containerId,
    { fps: 10, qrbox: {width: 250, height: 250} },
    false
  );
  
  html5QrcodeScanner.render(
    (decodedText) => {
      html5QrcodeScanner.clear();
      container.style.display = 'none';
      callback(decodedText);
    },
    (error) => {
      // Ignore routine scan errors
    }
  );
}

// Manufacturer: Scan Farmer QR
document.getElementById('btn-scan-farmer').addEventListener('click', () => {
  startScanner('scanner-container', (decodedText) => {
    let searchId = decodedText;
    const match = decodedText.match(/ID:\s(PROD-\d+)/);
    if (match) searchId = match[1];

    const db = getDB();
    const product = db.products.find(p => p.productId === searchId);
    
    if (product) {
      document.getElementById('man-verify-result').style.display = 'block';
      document.getElementById('mv-ai-step-2').style.display = 'block';
      document.getElementById('mv-ai-alert').style.display = 'none';
      document.getElementById('mv-report-section').style.display = 'none';
      document.getElementById('mv-photo').style.display = 'none';
      document.getElementById('mv-received-photo').value = '';
      document.getElementById('btn-run-ai').style.display = 'block';
      
      document.getElementById('mv-name').textContent = product.name;
      document.getElementById('mv-price').textContent = '₹' + (product.price || 'N/A');
      document.getElementById('mv-farmer').textContent = product.farmerDetails.name;
      document.getElementById('mv-location').textContent = product.farmerDetails.location;
      document.getElementById('mv-details').textContent = product.details;
      
      document.getElementById('m-prod-id').value = searchId;
      window.currentScannedProduct = product;
    } else {
      showAlert('Product not found in database.', 'error');
    }
  });
});

// Manufacturer: Run AI Analysis
document.getElementById('btn-run-ai').addEventListener('click', () => {
  const fileInput = document.getElementById('mv-received-photo').files[0];
  if (!fileInput) {
    showAlert('Please upload a photo of the received product first.', 'error');
    return;
  }
  
  document.getElementById('btn-run-ai').style.display = 'none';
  document.getElementById('mv-ai-loader').style.display = 'block';
  
  compressImage(fileInput, (base64Image) => {
    const product = window.currentScannedProduct;
    if (!product) return;
    
    compareImages(product.photoData, base64Image, (diffPercentage) => {
      setTimeout(() => { // Simulate processing time
        document.getElementById('mv-ai-loader').style.display = 'none';
        document.getElementById('mv-ai-step-2').style.display = 'none';
        
        // Show original photo
        const imgEl = document.getElementById('mv-photo');
        if (product.photoData) {
          imgEl.src = product.photoData;
          imgEl.style.display = 'block';
        }
        
        // 1.0% ultra strict difference threshold
        const isAuthentic = diffPercentage < 1.0; 
        
        const db = getDB();
        const pIndex = db.products.findIndex(p => p.productId === product.productId);
        db.products[pIndex].isVerifiedByAI = isAuthentic;
        saveDB(db);
        
        const alertBox = document.getElementById('mv-ai-alert');
        alertBox.style.display = 'block';
        
        if (isAuthentic) {
          alertBox.textContent = `✅ AI Verification Passed (Diff: ${diffPercentage.toFixed(1)}%). Match confirmed.`;
          alertBox.className = 'alert alert-success';
        } else {
          alertBox.textContent = `❌ AI Alert: High Discrepancy (Diff: ${diffPercentage.toFixed(1)}%). Product tampered!`;
          alertBox.className = 'alert alert-error';
          document.getElementById('mv-report-section').style.display = 'block';
        }
      }, 2000);
    });
  });
});

// Manufacturer: Upload Packaged Details
document.getElementById('man-upload-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const productId = document.getElementById('m-prod-id').value;
  const packagingDetails = document.getElementById('m-packaging-details').value;
  
  const db = getDB();
  const productIndex = db.products.findIndex(p => p.productId === productId);
  
  if (productIndex !== -1) {
    const consumerFinalId = 'CONS-' + productId;
    
    db.products[productIndex].status = 'Packaged by Manufacturer';
    db.products[productIndex].manufacturerDetails = {
      name: currentUser.username,
      packagingDetails
    };
    db.products[productIndex].consumerFinalId = consumerFinalId;
    saveDB(db);
    
    showAlert('Product updated and Final QR Generated!', 'success');
    document.getElementById('man-qr-result').style.display = 'block';
    
    document.getElementById('man-qr-result').innerHTML = `
      <h4>Final Consumer QR Code</h4>
      <canvas id="canvas-man-qr"></canvas>
      <p style="font-size: 0.8rem;">Attach this to the retail product.</p>
    `;
    const qrPayload = `TraceVeda Packaged Product\nID: ${consumerFinalId}\nOriginal Name: ${db.products[productIndex].name}\nFarmer Location: ${db.products[productIndex].farmerDetails.location}\n\n[Scan this QR inside the TraceVeda App to trace the full journey & view Photos!]`;
    generateQRCode('canvas-man-qr', qrPayload);
    
    loadMarketplaceData();
  } else {
    showAlert('Product not found', 'error');
  }
});

// Consumer: Scan Final QR
document.getElementById('btn-scan-consumer').addEventListener('click', () => {
  startScanner('con-scanner-container', (decodedText) => {
    let searchId = decodedText;
    const match = decodedText.match(/ID:\s(CONS-PROD-\d+)/);
    if (match) searchId = match[1];

    const db = getDB();
    const product = db.products.find(p => p.consumerFinalId === searchId);
    
    if (product) {
      document.getElementById('con-verify-result').style.display = 'block';
      document.getElementById('cv-ai-step-2').style.display = 'block';
      document.getElementById('cv-ai-alert').style.display = 'none';
      document.getElementById('cv-report-section').style.display = 'none';
      document.getElementById('cv-farmer-photo').style.display = 'none';
      document.getElementById('cv-received-photo').value = '';
      document.getElementById('btn-run-con-ai').style.display = 'block';
      
      document.getElementById('cv-farmer-name').textContent = product.farmerDetails.name;
      document.getElementById('cv-farmer-price').textContent = '₹' + (product.price || 'N/A');
      document.getElementById('cv-farmer-loc').textContent = product.farmerDetails.location;
      document.getElementById('cv-farmer-details').textContent = product.details;
      
      document.getElementById('cv-man-name').textContent = product.manufacturerDetails.name;
      document.getElementById('cv-man-details').textContent = product.manufacturerDetails.packagingDetails;
      
      window.currentConsumerProduct = product;
    } else {
      showAlert('Product not found in database.', 'error');
    }
  });
});

// Consumer: Run AI Analysis
document.getElementById('btn-run-con-ai').addEventListener('click', () => {
  const fileInput = document.getElementById('cv-received-photo').files[0];
  if (!fileInput) {
    showAlert('Please upload a photo of the received product first.', 'error');
    return;
  }
  
  document.getElementById('btn-run-con-ai').style.display = 'none';
  document.getElementById('cv-ai-loader').style.display = 'block';
  
  compressImage(fileInput, (base64Image) => {
    const product = window.currentConsumerProduct;
    if (!product) return;
    
    compareImages(product.photoData, base64Image, (diffPercentage) => {
      setTimeout(() => { 
        document.getElementById('cv-ai-loader').style.display = 'none';
        document.getElementById('cv-ai-step-2').style.display = 'none';
        
        const imgEl = document.getElementById('cv-farmer-photo');
        if (product.photoData) {
          imgEl.src = product.photoData;
          imgEl.style.display = 'block';
        }
        
        const isAuthentic = diffPercentage < 1.0; 
        
        const alertBox = document.getElementById('cv-ai-alert');
        alertBox.style.display = 'block';
        
        if (isAuthentic) {
          alertBox.textContent = `✅ AI Verification Passed (Diff: ${diffPercentage.toFixed(1)}%). Match confirmed.`;
          alertBox.className = 'alert alert-success';
        } else {
          alertBox.textContent = `❌ AI Alert: High Discrepancy (Diff: ${diffPercentage.toFixed(1)}%). Product tampered!`;
          alertBox.className = 'alert alert-error';
          document.getElementById('cv-report-section').style.display = 'block';
        }
      }, 2000);
    });
  });
});

// Checkout Form Submission
document.getElementById('checkout-form').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!currentCheckoutProduct) return;
  
  const qty = document.getElementById('chk-qty').value;
  const paymentMode = document.getElementById('chk-payment').value;
  const total = document.getElementById('chk-total').textContent;
  
  const db = getDB();
  const order = { 
    orderId: 'ORD-' + Date.now(), 
    productId: currentCheckoutProduct.productId, 
    orderedBy: currentUser.username, 
    role: currentUser.role, 
    status: 'Pending',
    quantity: qty,
    paymentMode: paymentMode,
    totalAmount: total
  };
  
  db.orders.push(order);
  saveDB(db);
  
  document.getElementById('checkout-form').style.display = 'none';
  document.getElementById('checkout-success').style.display = 'block';
});
