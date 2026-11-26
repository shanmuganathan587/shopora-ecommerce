require('dotenv').config();const db=require('./db');const bcrypt=require('bcryptjs');
(async()=>{try{
 const [u]=await db.query('SELECT id FROM users WHERE email=?',['admin@shopora.local']);
 if(!u.length)await db.query('INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,?)',
 ['Shopora Admin','admin@shopora.local',await bcrypt.hash('Admin@12345',12),'admin']);
 const [p]=await db.query('SELECT id FROM products LIMIT 1');
 if(!p.length){const items=[
 ['Canvas Tote','A sturdy everyday carryall.','Accessories',799,'https://images.unsplash.com/photo-1544816155-12df9643f363?w=900',24],
 ['Ceramic Cup','A tactile cup for slow mornings.','Home',549,'https://images.unsplash.com/photo-1514228742587-6b1558fcca3d?w=900',18],
 ['Studio Headphones','Comfortable over-ear headphones.','Tech',2499,'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=900',12],
 ['Linen Notebook','A notebook for ideas worth keeping.','Stationery',399,'https://images.unsplash.com/photo-1531346878377-a5be20888e57?w=900',40],
 ['Minimal Watch','A timeless everyday watch.','Accessories',3299,'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=900',9],
 ['Soft Throw','A soft woven layer for home.','Home',1899,'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?w=900',14]];
 for(const x of items)await db.query('INSERT INTO products(name,description,category,price,image_url,stock) VALUES(?,?,?,?,?,?)',x);}
 console.log('Seed complete. Admin: admin@shopora.local / Admin@12345');
 }catch(e){console.error(e.message);process.exitCode=1;}finally{await db.end();}})();
