require('dotenv').config();
const express = require('express');
const sql = require('mssql');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

const dbConfig = {
    user     : process.env.DB_USER,
    password : process.env.DB_PASSWORD,
    server   : process.env.DB_SERVER,
    database : process.env.DB_NAME,
    options  : {
        encrypt : false,
        trustservercertification : true
    }
};

async function connectToDatabase(){
    try{
        await sql.connect(dbConfig);
        console.log("Connected")
    }
    catch(err){
        console.error("Database Connection Failed ", err)
    }
}

connectToDatabase();

app.get('/data' , async(req , res) => {
    try{
        const result = await sql.query("SELECT * FROM INFORMATION_SCHEMA.TABLES");
        res.json(result.recordset);
    }
    catch(err){
        res.status(500).send(err.message);
    }
});

app.get('/products' , async (req , res) => {
    try{
        const result = await sql.query("SELECT * FROM Product");
        res.json(result.recordset);
    }
    catch(err){
        res.status(500).send(err.message);
    }
});

app.post('/register', async (req, res) => {
    const { username, email, address, phone, password } = req.body;


    if (!username || !email || !password || !phone) {
        return res.status(400).json({ message: "جميع الحقول مطلوبة" });
    }

    const transaction = new sql.Transaction();

    try {
        const checkRequest = new sql.Request();
        checkRequest.input('checkEmail', sql.NVarChar, email);
        const checkResult = await checkRequest.query("SELECT Count(*) as count FROM [User] WHERE Email = @checkEmail");
        
        console.log(`Email is ${email}`);
        console.log(`Research Result ${checkResult.recordset[0].count}`);

        if (checkResult.recordset[0].count > 0) {
            console.log(" Email is Exist");
            return res.status(400).json({ message: "هذا البريد مسجل بالفعل " });
        }

        await transaction.begin();

        const userRequest = new sql.Request(transaction);
        userRequest.input('username', sql.NVarChar, username);
        userRequest.input('email', sql.NVarChar, email);
        userRequest.input('address', sql.NVarChar, address);
        userRequest.input('phone', sql.NVarChar, phone);
        userRequest.input('password', sql.NVarChar, password);

        const userQuery = `
            INSERT INTO [User] ([Name], Email, [Address], Phone, [Password], Login_Status, Register_Date)
            VALUES (@username, @email, @address, @phone, @password, 'Active', GETDATE());
            SELECT SCOPE_IDENTITY() AS NewID;
        `;

        const userResult = await userRequest.query(userQuery);
        const newUserId = userResult.recordset[0].NewID;

        const custRequest = new sql.Request(transaction);
        custRequest.input('userId', sql.BigInt, newUserId);
        custRequest.input('name', sql.NVarChar, username);
        custRequest.input('address', sql.NVarChar, address);
        custRequest.input('email', sql.NVarChar, email);
        custRequest.input('cardInfo', sql.NVarChar, 'No Card Saved');
        custRequest.input('shipInfo', sql.NVarChar, 'Standard Shipping');

        const custQuery = `
            INSERT INTO Customer ([User_ID], [Name], [Address], Email, Card_Info, Shipping_Info)
            VALUES (@userId, @name, @address, @email, @cardInfo, @shipInfo);
        `;

        await custRequest.query(custQuery);

        await transaction.commit();
        console.log(" تم التسجيل بنجاح");
        res.status(200).json({ message: "تم تسجيل الحساب بنجاح" });

    } catch (err) {
        if (transaction._begun) await transaction.rollback();
        console.error("Registration Error:", err);
        
    
        if (err.number === 2627 || err.number === 2601) {
                 
            if (err.message.includes('Phone')) {
                return res.status(400).json({ message: "رقم الهاتف مسجل بالفعل" });
            }
            return res.status(400).json({ message: "البيانات مسجلة بالفعل (إيميل أو هاتف)" });
        }

        res.status(500).json({ message: "حدث خطأ في السيرفر" });
    }
});

app.post('/login' , async (req , res) => {
    const {email , password} = req.body;

    if(!email || !password){
        return res.status(400).json({message: "يجب ادخال البريد الالكتروني و كلمة المرور"});
    }

    try{
        const request = new sql.Request();
        request.input('email', sql.NVarChar, email);
        request.input('password', sql.NVarChar, password);

        const query = ' SELECT * FROM [User] WHERE Email = @email AND [Password] = @password';

        const result = await request.query(query);

        if(result.recordset.length > 0){
            const user = result.recordset[0];

            res.status(200).json({
                message : "تم تسجيل الدخول بنجاح",
                user:{
                    id : user.User_ID,
                    username : user.Name,
                    email : user.Email ,
                    address : user.Address ,
                    phone : user.Phone
                }
            });
        }
        else {
            res.status(401).json({message : "البريد الالكتروني او كلمة المرور غير صحيحة"});
        }
    }
    catch(err) {
        console.error("Login Error:" , err);
        res.status(500).json({message : "Error In Server"})
    }
});

app.post('/add-to-cart', async (req, res) => {
    const { userId, productId, quantity } = req.body;

    if (!userId || !productId || !quantity) {
        return res.status(400).json({ message: "بيانات ناقصة (User, Product, Quantity)" });
    }

    const transaction = new sql.Transaction();

    try {
        await transaction.begin();
        const request = new sql.Request(transaction);

        request.input('userId', sql.BigInt, userId);
        let cartCheckQuery = `SELECT Cart_ID FROM Cart WHERE [User_ID] = @userId AND [Status] = 'Active'`;
        let cartResult = await request.query(cartCheckQuery);

        let cartId;

        if (cartResult.recordset.length > 0) {
             cartId = cartResult.recordset[0].Cart_ID;
        } else {
            let createCartQuery = `
                INSERT INTO Cart (Date_Created, Last_Update, [Status], [User_ID])
                VALUES (GETDATE(), GETDATE(), 'Active', @userId);
                SELECT SCOPE_IDENTITY() AS NewCartID;
            `;
            let createResult = await request.query(createCartQuery);
            cartId = createResult.recordset[0].NewCartID;
        }

        request.input('cartId', sql.BigInt, cartId);
        request.input('productId', sql.BigInt, productId);
        request.input('qty', sql.Int, quantity);

        let checkItemQuery = `SELECT Quantity FROM Cart_LineItem WHERE Cart_ID = @cartId AND Product_ID = @productId`;
        let itemResult = await request.query(checkItemQuery);

        if (itemResult.recordset.length > 0) { 
            let updateItemQuery = `UPDATE Cart_LineItem SET Quantity = Quantity + @qty WHERE Cart_ID = @cartId AND Product_ID = @productId`;
            await request.query(updateItemQuery);
        } else {
            let insertItemQuery = `INSERT INTO Cart_LineItem (Cart_ID, Product_ID, Quantity, Date_Added) VALUES (@cartId, @productId, @qty, GETDATE())`;
            await request.query(insertItemQuery);
        }

        await request.query(`UPDATE Cart SET Last_Update = GETDATE() WHERE Cart_ID = @cartId`);

        await transaction.commit();
        res.status(200).json({ message: "تمت إضافة المنتج للسلة بنجاح" });

    } catch (err) {
        if (transaction._begun) await transaction.rollback();
        console.error("Add to Cart Error:", err);
        res.status(500).json({ message: "حدث خطأ أثناء الإضافة للسلة" });
    }
});

app.post('/remove-from-cart', async (req, res) => {
    const { userId, productId } = req.body;

    const transaction = new sql.Transaction();
    try {
        await transaction.begin();
        const request = new sql.Request(transaction);

        request.input('userId', sql.BigInt, userId);
        const getCartQuery = "SELECT Cart_ID FROM Cart WHERE [User_ID] = @userId AND [Status] = 'Active'";
        const cartResult = await request.query(getCartQuery);

        if (cartResult.recordset.length > 0) {
            const cartId = cartResult.recordset[0].Cart_ID;

            
            request.input('cartId', sql.BigInt, cartId);
            request.input('productId', sql.BigInt, productId);
            
            await request.query("DELETE FROM Cart_LineItem WHERE Cart_ID = @cartId AND Product_ID = @productId");
            
            await request.query("UPDATE Cart SET Last_Update = GETDATE() WHERE Cart_ID = @cartId");
        }

        await transaction.commit();
        res.status(200).json({ message: "تم حذف المنتج بنجاح" });

    } catch (err) {
        if (transaction._begun) await transaction.rollback();
        console.error("Remove Cart Error:", err);
        res.status(500).json({ message: "حدث خطأ أثناء الحذف" });
    }
});

app.post('/update-cart-quantity', async (req, res) => {
    const { userId, productId, quantity } = req.body;

    const transaction = new sql.Transaction();
    try {
        await transaction.begin();
        const request = new sql.Request(transaction);

        request.input('userId', sql.BigInt, userId);
        const getCartQuery = "SELECT Cart_ID FROM Cart WHERE [User_ID] = @userId AND [Status] = 'Active'";
        const cartResult = await request.query(getCartQuery);

        if (cartResult.recordset.length > 0) {
            const cartId = cartResult.recordset[0].Cart_ID;

             
            request.input('cartId', sql.BigInt, cartId);
            request.input('productId', sql.BigInt, productId);
            request.input('qty', sql.Int, quantity);

            await request.query("UPDATE Cart_LineItem SET Quantity = @qty WHERE Cart_ID = @cartId AND Product_ID = @productId");
            
            
            await request.query("UPDATE Cart SET Last_Update = GETDATE() WHERE Cart_ID = @cartId");
        }

        await transaction.commit();
        res.status(200).json({ message: "تم تحديث الكمية بنجاح" });

    } catch (err) {
        if (transaction._begun) await transaction.rollback();
        console.error("Update Quantity Error:", err);
        res.status(500).json({ message: "حدث خطأ أثناء التحديث" });
    }
});

app.get('/get-cart' , async(req , res) => {
    const userId = req.query.userId;

    if(!userId){
        return res.status(400).json({message : "Require User ID"});
    }
    try{
        const request = new sql.Request();
        request.input('uid' , sql.BigInt , userId);

        const query = `
            SELECT 
                P.Product_ID AS id, 
                P.Name AS name, 
                P.Current_Price AS price, 
                P.Image_URL AS image, 
                CLI.Quantity AS quantity
            FROM Cart C
            JOIN Cart_LineItem CLI ON C.Cart_ID = CLI.Cart_ID
            JOIN Product P ON CLI.Product_ID = P.Product_ID
            WHERE C.[User_ID] = @uid AND C.[Status] = 'Active'
        `;

        const result = await request.query(query);
        res.json(result.recordset);
    }
    catch(err){
        console.error("Get Cart Error:", err);
        res.status(500).send("Error fetching cart");
    }
});


app.post('/place-order', async (req, res) => {
    
    const { userId, fullname, address, phone, paymentMethod, totalAmount } = req.body;

    
    if (!userId) return res.status(400).json({ message: "User ID is missing" });

    const pool = await sql.connect(dbConfig);
    const transaction = new sql.Transaction(pool);

    try {
        await transaction.begin();
        const cartRequest = new sql.Request(transaction);
        const cartResult = await cartRequest
            .input('uId', sql.BigInt, userId)
            .query(`
                SELECT 
                    CLI.Product_ID, 
                    CLI.Quantity, 
                    P.Current_Price 
                FROM Cart C
                JOIN Cart_LineItem CLI ON C.Cart_ID = CLI.Cart_ID
                JOIN Product P ON CLI.Product_ID = P.Product_ID
                WHERE C.[User_ID] = @uId AND C.[Status] = 'Active'
            `);

        if (cartResult.recordset.length === 0) {
            await transaction.rollback();
            return res.status(400).json({ message: "السلة فارغة أو لا يوجد سلة نشطة" });
        }
        
        const cartItems = cartResult.recordset;
        
        const getCartIdReq = new sql.Request(transaction);
        const cartIdResult = await getCartIdReq.input('uId', sql.BigInt, userId).query("SELECT Cart_ID FROM Cart WHERE [User_ID] = @uId AND [Status] = 'Active'");
        const currentCartId = cartIdResult.recordset[0].Cart_ID;

        
        const orderRequest = new sql.Request(transaction);
        const orderResult = await orderRequest
            .input('uId', sql.BigInt, userId) // هنا لازم اليوزر يكون موجود في جدول Customer الأول
            .query(`
                INSERT INTO [Order] (Date_Created, Date_Shipping, [Status], [User_ID])
                OUTPUT INSERTED.Order_ID
                VALUES (GETDATE(), DATEADD(day, 3, GETDATE()), 'Processing', @uId);
            `);

        const newOrderId = orderResult.recordset[0].Order_ID;

     
        for (const item of cartItems) {
            const detailsRequest = new sql.Request(transaction);
            await detailsRequest
                .input('oId', sql.BigInt, newOrderId)
                .input('pId', sql.BigInt, item.Product_ID)
                .input('qty', sql.Int, item.Quantity)
                .input('cost', sql.Decimal(10, 2), item.Current_Price)
                .query(`
                    INSERT INTO Order_Details (Order_ID, Product_ID, Unit_Cost, Quantity)
                    VALUES (@oId, @pId, @cost, @qty);
                `);
            
            const stockReq = new sql.Request(transaction);
            await stockReq
                .input('qty', sql.Int, item.Quantity)
                .input('pId', sql.BigInt, item.Product_ID)
                .query("UPDATE [Product] SET Stock_Count = Stock_Count - @qty WHERE Product_ID = @pId");
        }

        
        const transId = 'TRX-' + Math.floor(Math.random() * 1000000) + '-' + Date.now();
        const payRequest = new sql.Request(transaction);
        await payRequest
            .input('tId', sql.VarChar(50), transId)
            .input('method', sql.VarChar(50), paymentMethod || 'Cash On Delivery')
            .input('amount', sql.Decimal(10, 2), totalAmount)
            .input('date', sql.DateTime, new Date())
            .input('oId', sql.BigInt, newOrderId)
            .query(`
                INSERT INTO Payment (Transaction_ID, Payment_Method, Amount, [Status], Date_Processed, Order_ID)
                VALUES (@tId, @method, @amount, 'Approved', @date, @oId)
            `);

        
        const shipRequest = new sql.Request(transaction);
        await shipRequest
            .input('type', sql.NVarChar(50), 'Standard')
            .input('cost', sql.Decimal(10, 2), 50.00) // تكلفة شحن ثابتة افتراضية
            .input('region', sql.NVarChar(50), address || 'Cairo') // العنوان كمنطقة
            .input('oId', sql.BigInt, newOrderId)
            .query(`
                INSERT INTO Shipping_Info (Sipping_Type, Shipping_Cost, Shipping_Region, Order_ID)
                VALUES (@type, @cost, @region, @oId)
            `);

        
        const clearItemsReq = new sql.Request(transaction);
        await clearItemsReq
            .input('cId', sql.BigInt, currentCartId)
            .query("DELETE FROM Cart_LineItem WHERE Cart_ID = @cId");

        const closeCartReq = new sql.Request(transaction);
        await closeCartReq
            .input('cId', sql.BigInt, currentCartId)
            .query("UPDATE Cart SET [Status] = 'Ordered', Last_Update = GETDATE() WHERE Cart_ID = @cId");


        
        await transaction.commit();

        console.log(`Order Done: ${newOrderId}`);
        res.status(200).json({ message: "Order placed successfully", orderId: newOrderId });

    } catch (err) {
        if (transaction) await transaction.rollback();
        console.error("Order Failed:", err);
        
        res.status(500).json({ message: "Failed to place order", error: err.message });
    }
});

app.get('/my-orders' , async(req , res) => {
    const userId = req.query.userId;

    if(!userId){
        return res.status(400).json({message : "User ID Require"});
    }

    try{
        const pool = await sql.connect(dbConfig);

        const result = await pool.request()
            .input('uId', sql.Int, userId)
            .query(`
                SELECT 
                    O.Order_ID, 
                    O.Date_Created, 
                    O.[Status],
                    (
                        SELECT ISNULL(SUM(OD.Quantity * OD.Unit_Cost), 0) 
                        FROM Order_Details OD 
                        WHERE OD.Order_ID = O.Order_ID
                    ) AS Total_Amount
                FROM [Order] O 
                WHERE O.User_ID = @uId 
                ORDER BY O.Date_Created DESC
            `);

        res.json(result.recordset);
    }
    catch(err){
        console.error("Error fetching orders:", err);
        res.status(500).json({ message: "Error fetching orders" });
    }
});

app.listen(PORT , () => {
    console.log(`Server is running on http://localhost:${PORT}`)
})


