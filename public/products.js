let products = [];

async function fetchProducts(){
    try{
        const response = await fetch('http://localhost:4000/products');
        const dbData = await response.json();
        products = dbData.map(item => {
            return {
                id          : item.Product_ID,
                name        : item.Name,
                price       : item.Current_Price + " ج.م" ,
                oldPrice    : null,
                image       : item.Image_URL ,
                description : item.Describtion,
                rating      : 5
            };
        });

        console.log("Product Loading Done : " , products);

        if(typeof displayProducts === 'function'){
            displayProducts(products);
        }
        else{
            console.log("No Display from script.js")
        }
    }

    catch(error){
        console.error("ERROR IS :" , error);
    }
}

fetchProducts()


