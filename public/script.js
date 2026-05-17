document.addEventListener('DOMContentLoaded', () => {
    const userProfile = JSON.parse(localStorage.getItem('user_profile'));

    
    if (userProfile && !userProfile.id && !userProfile.User_ID) {
        console.log("Found old data.. clearing now.");
        
        localStorage.removeItem('user_profile');
        
        alert("تحديث أمني: يرجى تسجيل الدخول مرة أخرى.");
        window.location.href = 'login.html';
    }
});

const header = document.querySelector('.main-header');
if (header) {
    window.addEventListener('scroll', () => {
        if (window.scrollY > 50) {
            header.style.boxShadow = '0 4px 12px rgba(0,0,0,0.15)';
        } else {
            header.style.boxShadow = '0 2px 10px rgba(0,0,0,0.1)';
        }
    });
}


let cart = JSON.parse(localStorage.getItem('cart')) || [];

 
cart = cart.filter(item => {
    if (typeof item !== 'object' || item === null) return false;
    if (typeof item.price !== 'number' || isNaN(item.price)) return false;
    if (item.price > 50000) return false;
    if (!item.name || item.name === 'undefined') return false;

    return true;
});
localStorage.setItem('cart', JSON.stringify(cart));


function updateCartIcon() {
    const cartCount = document.getElementById('cart-count');
    if (!cartCount) return;

    const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
    cartCount.textContent = totalItems;

    if (totalItems === 0) {
        cartCount.style.display = 'none';
    } else {
        cartCount.style.display = 'inline-block';
    }
}

updateCartIcon();

 
const gridButtons = document.querySelectorAll('.product-card button');
gridButtons.forEach(btn => {
    btn.addEventListener('click', (e) => {
        e.preventDefault();  
        const card = btn.closest('.product-card');

       
        let title = btn.getAttribute('data-name');
        let priceRaw = btn.getAttribute('data-price');
        let img = btn.getAttribute('data-img');

        if (!card && !title) return;  

        if (!title && card) {
            title = card.querySelector('h3').innerText;
        }

        if (!img && card) {
            img = card.querySelector('img').src;
        }

        if (!priceRaw && card) {
            let priceElement = card.querySelector('.price');
            if (!priceElement) {
                const ps = card.querySelectorAll('p');
                if (ps.length > 0) priceElement = ps[ps.length - 1];
            }
            priceRaw = priceElement ? priceElement.innerText : '0';
        }

        let price = parseFloat(String(priceRaw).replace(/[^0-9.]/g, ''));
        if (isNaN(price)) price = 0;

        addToCart({
            name: title,
            price: price,
            image: img,
            quantity: 1
        });
    });
});

 
const detailsBtn = document.querySelector('.add-cart-btn');  
if (detailsBtn) {
    detailsBtn.addEventListener('click', () => {
        const container = document.querySelector('.product-container');  
        if (!container) return;

        const img = container.querySelector('.product-image img').src;
        const title = container.querySelector('.product-details h1').innerText;
        const priceText = container.querySelector('.price').innerText;
 
        let price = parseInt(priceText.replace(/[^0-9]/g, ''));
        if (isNaN(price)) price = 0;

        const qtyInput = container.querySelector('input[type="number"]');
        const quantity = qtyInput ? parseInt(qtyInput.value) : 1;

        addToCart({
            name: title,
            price: price,
            image: img,
            quantity: quantity > 0 ? quantity : 1
        });
    });
}

 
async function addToCart(product){
    const userProfile = JSON.parse(localStorage.getItem('user_profile'));

    if (!userProfile) {
        alert("يجب تسجيل الدخول أولاً لإضافة منتجات للسلة");
        window.location.href = 'login.html';
        return;
    }

    const cartData = {
        userId: userProfile.id || userProfile.User_ID,  
        productId: product.id,  
        quantity: product.quantity || 1
    };

    try {
        const response = await fetch('http://localhost:4000/add-to-cart', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(cartData)
        });

        const result = await response.json();

        if(response.ok){
            const existingItem = cart.find(item => item.name === product.name);
            if(existingItem){
                existingItem.quantity += (product.quantity || 1);
            }
            else{
                cart.push(product);
            }

            localStorage.setItem('cart', JSON.stringify(cart));
            updateCartIcon();
            alert(result.message);
        }
        else{
            alert("فشل الإضافة: " + result.message);
        }

    } catch (error) {
        console.error('Error:', error);
        alert("حدث خطأ في الاتصال بالسيرفر");
    }
}

async function syncCartFromDB(userId){
    try{
        const response = await fetch(`http://localhost:4000/get-cart?userId=${userId}`);
        const dbCart = await response.json();

        if(Array.isArray(dbCart) && dbCart.length > 0){
            const formattedCart = dbCart.map(item => ({
                ...item,
                image: item.image && !item.image.startsWith('http') && !item.image.startsWith('images/') 
                       ? `http://localhost:4000/uploads/${item.image}` 
                       : item.image
            }));

            cart = formattedCart;
            localStorage.setItem('cart' , JSON.stringify(cart));
            updateCartIcon();  
        }
        else{
            cart = [];
            localStorage.setItem('cart' , JSON.stringify([]));
            updateCartIcon();
        }
    }
    catch(error){
        console.error("فشل استرجاع السلة:", error); 
    }
}


function loadCartPage() {
    const cartTableBody = document.getElementById('cart-table-body');
    const totalEl = document.getElementById('cart-total');

    if (!cartTableBody || !totalEl) return;

    cartTableBody.innerHTML = ''; 
    let total = 0;

    if (cart.length === 0) {
        cartTableBody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding: 30px;">سلة المشتريات فارغة</td></tr>';
        totalEl.textContent = '0 ج.م';
        return;
    }

    cart.forEach((item, index) => {
        const rowTotal = item.price * item.quantity;
        total += rowTotal;

        const row = document.createElement('tr');
        row.innerHTML = `
        <tr style="border-bottom: 1px solid #eee;">
            <td style="padding: 15px; text-align: right;">
                <div style="display: flex; align-items: center; gap: 15px;">
                    <img src="${item.image}" alt="${item.name}" style="width: 70px; height: 80px; object-fit: cover; border-radius: 5px;">
                    <div style="display: flex; flex-direction: column;">
                        <span style="font-weight: bold; font-size: 16px;">${item.name}</span>
                        <span style="color: #777; font-size: 14px;">DRAGON</span>
                    </div>
                </div>
            </td>
            <td style="padding: 15px; text-align: center; font-weight: bold;">${item.price} ج.م</td>
            <td style="padding: 15px; text-align: center;">
                <input type="number" value="${item.quantity}" min="1" 
                       style="width: 60px; padding: 5px; text-align: center; border: 1px solid #ddd; border-radius: 4px;"
                       onchange="updateQuantity(${index}, this.value)">
            </td>
            <td style="padding: 15px; text-align: center; color: #d00; font-weight: bold;">
                ${rowTotal} ج.م
            </td>
            <td style="text-align: center;">
                <button onclick="removeFromCart(${index})" style="background: none; border: none; color: red; cursor: pointer;">
                    <i class="fas fa-trash"></i>
                </button>
            </td>
        </tr>
        `;
        cartTableBody.appendChild(row);
    });

    totalEl.textContent = `${total} ج.م`;
}

window.updateQuantity = async function (index, newQty) {
    newQty = parseInt(newQty);
    if (newQty < 1 || isNaN(newQty)) newQty = 1;

    const item = cart[index];
    
    cart[index].quantity = newQty;
    localStorage.setItem('cart', JSON.stringify(cart));
    loadCartPage();
    updateCartIcon();

    const userProfile = JSON.parse(localStorage.getItem('user_profile'));
    
    if (userProfile && (userProfile.id || userProfile.User_ID)) {
        try {
            await fetch('http://localhost:4000/update-cart-quantity', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    userId: userProfile.id || userProfile.User_ID,
                    productId: item.id, 
                    quantity: newQty
                })
            });
            console.log("تم تحديث الكمية ", newQty);
        } catch (error) {
            console.error("فشل تحديث الكمية في السيرفر:", error);
        }
    }
};

window.removeFromCart = async function (index) {
    const item = cart[index];  
    if (!item) return;

    
    const userProfile = JSON.parse(localStorage.getItem('user_profile'));
    
    if (userProfile && (userProfile.id || userProfile.User_ID)) {
        try {
            await fetch('http://localhost:4000/remove-from-cart', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    userId: userProfile.id || userProfile.User_ID,
                    productId: item.id  
                })
            });
            console.log("تم الحذف من قاعدة البيانات");
        } catch (error) {
            console.error("فشل الاتصال بالسيرفر للحذف:", error);
        }
    }

    cart.splice(index, 1);
    localStorage.setItem('cart', JSON.stringify(cart));
    loadCartPage();
    updateCartIcon();
};

document.addEventListener('DOMContentLoaded', loadCartPage);

const searchBtn = document.getElementById('search-btn');
const searchInput = document.getElementById('search-input');

if (searchBtn && searchInput) {
     
    const performSearch = () => {
        const term = searchInput.value.trim();
        if (term) {
            window.location.href = 'index.html?search=' + encodeURIComponent(term);
        }
    };

    searchBtn.addEventListener('click', () => {
        if (searchInput.value.trim()) {
            performSearch();
        } else {
            searchInput.classList.toggle('active');
            if (searchInput.classList.contains('active')) {
                searchInput.focus();
            }
        }
    });

    searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            performSearch();
        }
    });

    const filterProducts = (term) => {
        const products = document.querySelectorAll('.product-card');
        if (products.length === 0) return;  

        term = term.toLowerCase();
        products.forEach(product => {
            const title = product.querySelector('h3').innerText.toLowerCase();
            if (title.includes(term)) {
                product.style.display = 'block';
            } else {
                product.style.display = 'none';
            }
        });
    };

    searchInput.addEventListener('keyup', (e) => {
        if (document.querySelector('.products-grid')) {
            filterProducts(e.target.value);
        }
    });
 
    const urlParams = new URLSearchParams(window.location.search);
    const searchTerm = urlParams.get('search');

    if (searchTerm) {
        searchInput.value = searchTerm;
        searchInput.classList.add('active');  

        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => filterProducts(searchTerm));
        } else {
            filterProducts(searchTerm);
        }
 
        const productsGrid = document.querySelector('.products-grid');
        if (productsGrid) {
            setTimeout(() => {
                productsGrid.scrollIntoView({ behavior: 'smooth' });
            }, 100);
        }
    }
}


if (window.location.pathname.includes('product_details.html')) {
    const urlParams = new URLSearchParams(window.location.search);

    const id = urlParams.get('id');
    const name = urlParams.get('name');
    const price = urlParams.get('price');
    const img = urlParams.get('img');
    const desc = urlParams.get('desc');   
    const stock = urlParams.get('stock');


    if (name) {
        const titleEl = document.querySelector('.product-details h1');
        if (titleEl) {
            titleEl.innerText = name;
            document.title = `${name} - تفاصيل المنتج`;
        }
    }
    if (price) {
        const priceEl = document.querySelector('.product-details .price');
        if (priceEl) priceEl.innerText = price + ' EGP';
    }
    if (img) {
        const imgEl = document.querySelector('.product-image img');
        if (imgEl) imgEl.src = img;
    }
    if (desc && desc !== 'undefined') {
        const descEl = document.querySelector('.desc');
        if (descEl) descEl.innerText = desc;
    }


    const stockMsg = document.getElementById('stock-message');
    const addBtn = document.querySelector('.add-cart-btn');
    const qtyInput = document.querySelector('input[type="number"]');  
    
    let stockCount = parseInt(stock);
    if (isNaN(stockCount)) stockCount = 0;
    

    if (stockMsg && addBtn) {
        if (stockCount === 0) {
            stockMsg.innerText = "نفذت الكمية";
            stockMsg.style.color = "red";
            addBtn.innerText = "غير متوفر";
            addBtn.style.background = "#ccc";
            addBtn.disabled = true;
        } else {
            stockMsg.innerText = stockCount < 5 ? ` متبقي${stockCount} فقط` : `متوفر (${stockCount} قطعة)`;
            stockMsg.style.color = stockCount < 5 ? "DarkOrange" : "green";
            
            addBtn.disabled = false;
            addBtn.style.background = "#CF0A0A";
            addBtn.innerText = "ADD TO CART";
        }
    }

    if (addBtn && !addBtn.disabled) {
        
        const newBtn = addBtn.cloneNode(true);
        addBtn.parentNode.replaceChild(newBtn, addBtn);

        newBtn.addEventListener('click', () => {
            
            const quantity = qtyInput ? parseInt(qtyInput.value) : 1;
            
            if (quantity > stockCount) {
                alert(`عفواً، أقصى كمية متاحة هي ${stockCount}`);
                return;
            }

            addToCart({
                id : id ,
                name: name,
                price: parseFloat(price),
                image: img,
                quantity: quantity
            });
        });
    }
}


window.saveOrder = function (customerDetails) {
    const cart = JSON.parse(localStorage.getItem('cart')) || [];
    if (cart.length === 0) return;

    const orders = JSON.parse(localStorage.getItem('orders')) || [];
    const total = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);

    const newOrder = {
        id: '#ORD-' + Math.floor(Math.random() * 1000000),
        date: new Date().toLocaleDateString('en-CA'),  
        total: total,
        status: 'Pending',
        items: cart,
        customer: customerDetails
    };

    orders.push(newOrder);
    localStorage.setItem('orders', JSON.stringify(orders));
};

 
window.loadOrdersPage = async function () {
    const ordersTableBody = document.getElementById('orders-table-body');
    if (!ordersTableBody) return;

    
    const userProfile = JSON.parse(localStorage.getItem('user_profile'));
    if (!userProfile || (!userProfile.id && !userProfile.User_ID)) {
        ordersTableBody.innerHTML = '<tr><td colspan="5" style="text-align:center;">يرجى تسجيل الدخول لعرض طلباتك</td></tr>';
        return;
    }

    const userId = userProfile.id || userProfile.User_ID;

    try {
        
        const response = await fetch(`http://localhost:4000/my-orders?userId=${userId}`);
        const orders = await response.json();

        ordersTableBody.innerHTML = '';

        if (orders.length === 0) {
            ordersTableBody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding: 30px;">لا توجد طلبات سابقة.</td></tr>';
            return;
        }

        
        orders.forEach(order => {
            
            const dateObj = new Date(order.Date_Created);
            const dateString = dateObj.toLocaleDateString('en-CA'); // YYYY-MM-DD

             
            let statusColor = '#d97706'; 
            if (order.Status === 'Delivered') statusColor = 'green';
            if (order.Status === 'Canceled') statusColor = 'red';

            const finalPrice = order.Total_Amount || 0;

            const row = document.createElement('tr');
            row.innerHTML = `
                <td style="padding: 15px; text-align: center; font-weight: bold;">
                    #ORD-${order.Order_ID} 
                </td>
                <td style="padding: 15px; text-align: center;">${dateString}</td>
                <td style="padding: 15px; text-align: center; font-weight: bold;">${order.Total_Amount} EGP</td>
                <td style="padding: 15px; text-align: center;">
                    <span style="background: #fef3c7; color: ${statusColor}; padding: 5px 10px; border-radius: 15px; font-size: 0.9rem; font-weight: bold;">
                        ${order.Status}
                    </span>
                </td>
                <td style="padding: 15px; text-align: center;">
                    <button onclick="viewOrderDetails(${order.Order_ID})" style="background: #0b1120; color: white; border: none; padding: 5px 10px; border-radius: 5px; cursor: pointer;">
                        عرض
                    </button>
                </td>
            `;
            ordersTableBody.appendChild(row);
        });

    } catch (error) {
        console.error("فشل تحميل الطلبات:", error);
        ordersTableBody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:red;">حدث خطأ في الاتصال بالسيرفر</td></tr>';
    }
};
 

if (window.location.pathname.includes('orders.html')) {
    document.addEventListener('DOMContentLoaded', loadOrdersPage);
}

 
if (window.location.pathname.includes('orders.html')) {
    document.addEventListener('DOMContentLoaded', loadOrdersPage);
}

 
if (window.location.pathname.includes('login.html')) {
    const loginForm = document.querySelector('.auth-form');

    if (loginForm) {
        loginForm.addEventListener('submit', async(e) => {
            e.preventDefault();

            const email = document.getElementById('email').value;
            const password = document.getElementById('password').value;
 
            if (!email.endsWith('@gmail.com')) {
                alert("عذراً، يجب استخدام بريد Gmail فقط (@gmail.com)");
                return;
            }

            if (!/^\d+$/.test(password)) {
                alert(" كلمة المرور يجب أن تكون أرقاماً فقط");
                return;
            }

            try {
                const response = await fetch('http://localhost:4000/login' , {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body : JSON.stringify({email , password})
                });

                const result = await response.json();

                if(response.ok){
                    const user = result.user;
                    localStorage.setItem('user_profile', JSON.stringify(result.user));

                    await syncCartFromDB(user.id || user.User_ID);

                    alert("تم تسجيل الدخول بنجاح!");
                    window.location.href = 'index.html';
                }
                else{
                    alert(result.message || "بيانات الدخول غير صحيحة");
                }
            }
            catch(error){
                console.error('Login Error ' , error);
                alert("Error In Connetion Server")
            }
        });
    }
}

 
if (window.location.pathname.includes('register.html')) {
    const regForm = document.querySelector('.auth-form');

    if (regForm) {
        regForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const username = document.getElementById('username').value;
            const email = document.getElementById('email').value;
            const address = document.getElementById('reg-address').value;
            const phone = document.getElementById('reg-phone').value;
            const password = document.getElementById('password').value;

 
            if (!email.endsWith('@gmail.com')) {
                alert("يجب استخدام بريد Gmail فقط");
                return;
            }

 
            const phoneRegex = /^(010|011|012|015)\d{8}$/;
            if (!phoneRegex.test(phone)) {
                alert("رقم الهاتف غير صحيح. يجب أن يبدأ بـ 010/011/012/015 ويتكون من 11 رقم");
                return;
            }

 
            if (!/^\d+$/.test(password)) {
                alert("كلمة المرور يجب أن تكون أرقاماً فقط");
                return;
            }

            const userData = {
                username: username,
                email: email,
                address: address,
                phone: phone,
                password: password
            };

            try {
                const response = await fetch('http://localhost:4000/register', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(userData)
                });

                const result = await response.json();

                if (response.ok){
                    const savedUser = {
                        username: username,
                        email: email,
                        address: address,
                        phone: phone,
                        id : result.user ? result.user.id : null
                    };

                    localStorage.setItem('user_profile', JSON.stringify(savedUser));

                    localStorage.removeItem('cart');
                    cart = [];
                    updateCartIcon();


                    alert('تم انشاء الحساب بنجاح')
                    window.location.href = 'index.html';
                }
                else {
                    alert('فشل التسجيل: ' + (result.message || 'حدث خطأ ما'));
                }
            }

            catch(error){
                console.error('Error:', error);
                alert('فشل الاتصال بالسيرفر. تأكد أن السيرفر يعمل.');
            }

        });
    }
}

 
if (window.location.pathname.includes('checkout.html')) {
    document.addEventListener('DOMContentLoaded', () => {
        const userProfile = JSON.parse(localStorage.getItem('user_profile'));
        if (userProfile) {
            const nameInput = document.getElementById('fullname');
            const addressInput = document.getElementById('address');
            const phoneInput = document.getElementById('phone');

            if (nameInput) nameInput.value = userProfile.username;
            if (addressInput) addressInput.value = userProfile.address;
            if (phoneInput) phoneInput.value = userProfile.phone;
        }
    });
}

function displayProducts(products){
    const container = document.getElementById('products-container');

    if(!container) return;

    container.innerHTML = '';

    products.forEach(product => {

        let productName = product.Name || product.name || "No name Product";
        let productPrice = product.Current_Price || product.price || 0;

        let productDesc = product.Describtion || "No Founded Description";
        let productStock = product.Stock_Count !== undefined ? product.Stock_Count : 10;

        let dbImage = product.Image_URL || product.image;
        let imageUrl = dbImage;

        if(dbImage && !dbImage.startsWith('http') && !dbImage.startsWith('images/')){
            imageUrl = `http://localhost:4000/uploads/${dbImage}`;
        }
        else if (dbImage && dbImage.startsWith('images/')) {
            imageUrl = dbImage; 
        }

        
        let priceNumber = parseFloat(productPrice);
        
        const detailsLink = `product_details.html?id=${product.Product_ID}&name=${encodeURIComponent(productName)}&price=${priceNumber}&img=${encodeURIComponent(imageUrl)}&desc=${encodeURIComponent(productDesc)}&stock=${productStock}`;

        const card = document.createElement('div');
        card.className = 'product-card'

         card.innerHTML = `
            <div class="product-image">
                <img src="${imageUrl}" alt="${productName}" onerror="this.src='https://via.placeholder.com/300?text=No+Image'">
                
                <button class="add-to-cart-btn" style="background-color: #CF0A0A; color: white; border: none;">
                    إضافة للسلة <i class="fas fa-shopping-cart"></i>
                </button>
            </div>

            <div class="product-info">
                <div class="brand-name">DRAGON</div> 
                <h3 class="product-title">${productName}</h3>
                
                <div class="price">
                    <span class="new-price">${priceNumber} EGP</span>
                </div>

                <div class="rating">
                    <i class="fas fa-star"></i><i class="fas fa-star"></i><i class="fas fa-star"></i><i class="fas fa-star"></i><i class="fas fa-star"></i>
                </div>

                <a href="${detailsLink}" 
                    style="display: block; margin-top: 10px; color: #555; font-size: 0.9rem; text-decoration: none;">
                     عرض التفاصيل
                </a>
            </div>`;

        const btn = card.querySelector('.add-to-cart-btn');
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            addToCart({
                id : product.Product_ID ,
                name: productName,
                price: priceNumber,
                image: imageUrl,
                quantity: 1
            });
        });

        container.appendChild(card);
    });
}

document.addEventListener('DOMContentLoaded' , () => {
    const container = document.getElementById('products-container');
    if (!container) return;

    fetch('http://localhost:4000/products')
    .then(response => response.json())
    .then(products => {
        const path = window.location.pathname;
        let targetCategoryId = null;

        if(path.includes('shirts.html')){
            targetCategoryId = 1;
        }
        else if (path.includes('pants.html')){
            targetCategoryId = 2;
        }
        else if (path.includes('hoodies.html')) {
                targetCategoryId = 3;
        }
        else if (path.includes('accessories.html')) {
                targetCategoryId = 4;
        }

        let filteredProducts = products;
        if (targetCategoryId !== null){
            filteredProducts = products.filter(p => Number(p.Category_ID) === targetCategoryId);
        }

        if (filteredProducts.length === 0){
            container.innerHTML = '<h3 style="text-align:center; width:100%"> No Products Now </h3>';
        }
        else{
            displayProducts(filteredProducts);
        }
    })
    .catch(error => {
            console.error('Error fetching products:', error);
            container.innerHTML = '<p style="color:red; text-align:center;">فشل تحميل المنتجات. تأكد من تشغيل السيرفر وعنوان API</p>';
        });
});

 
if (window.location.pathname.includes('checkout.html') || window.location.pathname.includes('check.html')) {
    
      
    const userProfile = JSON.parse(localStorage.getItem('user_profile'));
    if (userProfile) {
        if(document.getElementById('fullname')) document.getElementById('fullname').value = userProfile.username || '';
        if(document.getElementById('address')) document.getElementById('address').value = userProfile.address || '';
        if(document.getElementById('phone')) document.getElementById('phone').value = userProfile.phone || '';
    }


    const checkoutForm = document.querySelector('form');
    
    if (checkoutForm) {
        checkoutForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            
            const currentCart = JSON.parse(localStorage.getItem('cart')) || [];
            if (currentCart.length === 0) {
                alert("السلة فارغة!");
                return;
            }

            const paymentMethod = document.getElementById('payment') ? document.getElementById('payment').value : 'cod';

             
            if (paymentMethod === 'credit') {
                 
                const tempOrderData = {
                    fullname: document.getElementById('fullname').value,
                    address: document.getElementById('address').value,
                    phone: document.getElementById('phone').value,
                    totalAmount: currentCart.reduce((sum, item) => sum + (item.price * item.quantity), 0)
                };
                localStorage.setItem('temp_order_data', JSON.stringify(tempOrderData));
                
                 
                window.location.href = 'payment.html';
                return;
            }

            
            const totalAmount = currentCart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
            const orderData = {
                userId: userProfile ? (userProfile.id || userProfile.User_ID) : null,
                fullname: document.getElementById('fullname').value,
                address: document.getElementById('address').value,
                phone: document.getElementById('phone').value,
                paymentMethod: 'Cash On Delivery',
                totalAmount: totalAmount
            };

            if (!orderData.userId) {
                alert("يرجى تسجيل الدخول");
                window.location.href = 'login.html';
                return;
            }

            try {
                const response = await fetch('http://localhost:4000/place-order', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(orderData)
                });

                const result = await response.json();

                if (response.ok) {
                    alert(`  تم استلام طلبك بنجاح!\nرقم الطلب: ${result.orderId}`);
                    localStorage.removeItem('cart');
                    cart = [];
                    updateCartIcon();
                    window.location.href = 'index.html';
                } else {
                    alert("فشل الطلب: " + result.message);
                }
            } catch (error) {
                console.error("Checkout Error:", error);
                alert("حدث خطأ في الاتصال بالسيرفر");
            }
        });
    }
}


if (window.location.pathname.includes('payment.html')) {
    
    document.addEventListener('DOMContentLoaded', () => {
        
        const tempData = JSON.parse(localStorage.getItem('temp_order_data'));
        const userProfile = JSON.parse(localStorage.getItem('user_profile'));


        if (!tempData) {
            alert("حدث خطأ! لا توجد بيانات للطلب. سيتم تحويلك لصفحة إتمام الشراء.");
            window.location.href = 'checkout.html';
            return;
        }

        const totalDisplay = document.querySelector('.total-amount'); 
        if (totalDisplay) {
            totalDisplay.innerText = tempData.totalAmount + " EGP";
        }

         
        const paymentForm = document.querySelector('form');
        if (paymentForm) {
            paymentForm.addEventListener('submit', async (e) => {
                e.preventDefault();

                
                const cardNum = document.getElementById('card-number')?.value;  
 
                const orderData = {
                    userId: userProfile ? (userProfile.id || userProfile.User_ID) : null,
                    fullname: tempData.fullname,
                    address: tempData.address,
                    phone: tempData.phone,
                    paymentMethod: 'Credit Card',    
                    totalAmount: tempData.totalAmount
                };

                try {
                      
                    const submitBtn = paymentForm.querySelector('button[type="submit"]');
                    if(submitBtn) {
                        submitBtn.innerText = "جاري المعالجة...";
                        submitBtn.disabled = true;
                    }

                   
                    const response = await fetch('http://localhost:4000/place-order', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(orderData)
                    });

                    const result = await response.json();

                    if (response.ok) {
                        alert(`  تم الدفع بنجاح!\nرقم الطلب: ${result.orderId}`);
                        
                         
                        localStorage.removeItem('cart');
                        localStorage.removeItem('temp_order_data');  
                        
                        
                        window.location.href = 'index.html';
                    } else {
                        alert("فشل الدفع: " + result.message);
                        if(submitBtn) {
                            submitBtn.innerText = "تأكيد الدفع";
                            submitBtn.disabled = false;
                        }
                    }
                } catch (error) {
                    console.error("Payment Error:", error);
                    alert("حدث خطأ في الاتصال بالسيرفر");
                    if(submitBtn) {  
                        submitBtn.innerText = "تأكيد الدفع";
                        submitBtn.disabled = false;
                    }
                }
            });
        }
    });
}


