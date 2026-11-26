const $ = (selector) => document.querySelector(selector);
const state = {
  token: localStorage.getItem('shop_token'),
  user: JSON.parse(localStorage.getItem('shop_user') || 'null'),
  cart: JSON.parse(localStorage.getItem('shop_cart') || '[]'),
  products: [], allProducts: [], categories: [], mode: 'login', priceCap: null
};

const money = value => '₹' + Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const headers = () => ({ 'Content-Type': 'application/json', ...(state.token ? { Authorization: 'Bearer ' + state.token } : {}) });
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));

async function api(path, options = {}) {
  const response = await fetch('/api' + path, { ...options, headers: { ...headers(), ...(options.headers || {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || 'Something went wrong.');
  return data;
}
function toast(message) {
  const element = $('#toast'); element.textContent = message; element.classList.add('show');
  clearTimeout(toast.timer); toast.timer = setTimeout(() => element.classList.remove('show'), 2400);
}
function saveCart() {
  localStorage.setItem('shop_cart', JSON.stringify(state.cart));
  $('#cartCount').textContent = state.cart.reduce((sum, item) => sum + Number(item.quantity), 0);
}
function updateAccount() {
  $('#accountBtn').textContent = state.user ? 'Hi, ' + state.user.name.split(' ')[0] : 'Sign in';
  $('#ordersNav').classList.toggle('hidden', !state.user);
  $('#adminNav').classList.toggle('hidden', state.user?.role !== 'admin');
  $('#admin').classList.toggle('hidden', state.user?.role !== 'admin');
}
function showModal(content) { $('#modalBody').innerHTML = content; $('#overlay').classList.remove('hidden'); }
function closeModal() { $('#overlay').classList.add('hidden'); }

async function loadCategories() {
  state.categories = await api('/categories');
  $('#categoryFilter').innerHTML = '<option value="All">All categories</option>' + state.categories.map(category => `<option value="${escapeHTML(category)}">${escapeHTML(category)}</option>`).join('');
}
function categoryFor(keyword) {
  return state.categories.find(category => category.toLowerCase() === keyword.toLowerCase()) ||
    state.categories.find(category => category.toLowerCase().includes(keyword.toLowerCase()));
}
async function loadProducts() {
  const query = encodeURIComponent($('#searchInput').value.trim());
  const category = encodeURIComponent($('#categoryFilter').value);
  let list = await api(`/products?q=${query}&category=${category}`);
  if (state.priceCap !== null) list = list.filter(product => Number(product.price) <= state.priceCap);
  const sort = $('#sortFilter').value;
  if (sort === 'price-low') list.sort((a,b) => Number(a.price) - Number(b.price));
  if (sort === 'price-high') list.sort((a,b) => Number(b.price) - Number(a.price));
  if (sort === 'name') list.sort((a,b) => a.name.localeCompare(b.name));
  state.products = list;
  $('#resultCount').textContent = list.length ? `${list.length} ${list.length === 1 ? 'find' : 'finds'} in the collection` : 'No matching pieces — try another filter';
  $('#productGrid').innerHTML = list.length ? list.map((product, index) => `
    <article class="product-card" style="animation-delay:${Math.min(index,8)*45}ms">
      <div class="product-media"><img src="${escapeHTML(product.image_url || 'https://images.unsplash.com/photo-1490312278390-ab64016e0aa9?w=800&auto=format&fit=crop')}" alt="${escapeHTML(product.name)}" loading="lazy" onerror="this.src='https://images.unsplash.com/photo-1490312278390-ab64016e0aa9?w=800&auto=format&fit=crop'"><span class="product-index">NO. ${String(index + 1).padStart(2, '0')}</span></div>
      <div class="product-info"><span class="product-category">${escapeHTML(product.category)}</span><h3>${escapeHTML(product.name)}</h3><p>${escapeHTML(product.description || 'A useful little upgrade for your everyday.')}</p><div class="product-bottom"><span class="price">${money(product.price)}</span><button class="add" data-add="${product.id}" ${Number(product.stock) < 1 ? 'disabled' : ''}>${Number(product.stock) > 0 ? 'Add to bag +' : 'Sold out'}</button></div></div>
    </article>`).join('') : `<div class="empty-state"><strong>Nothing here just yet.</strong><p>Try another category or clear your filters to explore the full collection.</p><button type="button" id="emptyClear">View all finds ↗</button></div>`;
}
async function loadAdminProducts() {
  if (state.user?.role !== 'admin') return;
  state.allProducts = await api('/products');
  $('#adminProducts').innerHTML = state.allProducts.map(product => `<div class="row"><span>${escapeHTML(product.name)} · ${money(product.price)} · Stock ${product.stock}</span><span><button data-edit="${product.id}">Edit</button> <button data-delete="${product.id}">Delete</button></span></div>`).join('') || '<p>No products yet.</p>';
}
async function loadOrders() {
  if (!state.user) return;
  const orders = await api('/orders');
  $('#ordersList').innerHTML = orders.length ? orders.map(order => {
    const items = Array.isArray(order.items) ? order.items : [];
    const itemRows = items.map(item => {
      const unit = Number(item.unit_price ?? item.price ?? 0);
      const quantity = Number(item.quantity || 0);
      return `<tr><td><strong>${escapeHTML(item.product_name)}</strong></td><td>${quantity}</td><td>${money(unit)}</td><td>${money(unit * quantity)}</td></tr>`;
    }).join('');
    const created = order.created_at ? new Date(order.created_at).toLocaleDateString('en-IN', { day:'numeric', month:'short', year:'numeric' }) : '';
    return `<article class="order-card">
      <div class="order-card-head"><div><span class="order-kicker">ORDER #${order.id}${created ? ' · ' + created : ''}</span><h3>${items.length} ${items.length === 1 ? 'item' : 'items'} ordered</h3></div><span class="order-status">${escapeHTML(order.status)}</span></div>
      <div class="order-table-wrap"><table class="order-items-table"><thead><tr><th>Product</th><th>Qty</th><th>Unit price</th><th>Subtotal</th></tr></thead><tbody>${itemRows}</tbody></table></div>
      <div class="order-card-foot"><div><span>Deliver to</span><strong>${escapeHTML(order.shipping_name || state.user.name)}</strong><small>${escapeHTML(order.shipping_address || '')}${order.phone ? ' · ' + escapeHTML(order.phone) : ''}</small></div><div class="order-total"><span>Order total</span><strong>${money(order.total)}</strong></div></div>
    </article>`;
  }).join('') : '<div class="orders-empty"><h3>No orders yet.</h3><p>Your next favourite is waiting to be found.</p><a href="#shop">Explore the shop ↗</a></div>';
  if (state.user.role === 'admin') {
    $('#adminOrders').innerHTML = orders.map(order => `<div class="order"><span>Order #${order.id} · ${escapeHTML(order.customer_name || order.shipping_name || 'Customer')} · ${money(order.total)}<br>${order.items.map(item => `${escapeHTML(item.product_name)} × ${item.quantity}`).join(', ')}</span><span><select id="status-${order.id}"><option>Processing</option><option>Shipped</option><option>Delivered</option><option>Cancelled</option></select> <button data-status="${order.id}">Save</button></span></div>`).join('') || '<p>No orders yet.</p>';
    orders.forEach(order => { const select = $('#status-' + order.id); if (select) select.value = order.status === 'Placed' ? 'Processing' : order.status; });
  }
}

function renderRoute() {
  const route = (location.hash || '#top').slice(1).toLowerCase();
  const isOrders = route === 'orders';
  const isAdmin = route === 'admin' && state.user?.role === 'admin';
  document.body.classList.toggle('route-account', isOrders || isAdmin);
  document.body.classList.toggle('route-orders', isOrders);
  document.body.classList.toggle('route-admin', isAdmin);
  $('#orders').classList.toggle('hidden', !isOrders || !state.user);
  $('#admin').classList.toggle('hidden', !isAdmin);
  if (isOrders && state.user) loadOrders().catch(error => toast(error.message));
  if (isAdmin) loadAdminProducts().catch(error => toast(error.message));
  if (isOrders || isAdmin) window.scrollTo({ top: 0, behavior: 'auto' });
}
function authView(mode = 'login') {
  state.mode = mode;
  showModal(`<small>YOUR SHOPORA ACCOUNT</small><h2>${mode === 'login' ? 'Welcome back.' : 'Create account.'}</h2>
    <div class="tabs"><button data-mode="login" class="${mode === 'login' ? 'active' : ''}">Sign in</button><button data-mode="register" class="${mode === 'register' ? 'active' : ''}">Register</button></div>
    <form id="authForm">${mode === 'register' ? '<label>Name<input id="aName" required autocomplete="name"></label>' : ''}
    <label>Email<input id="aEmail" type="email" required autocomplete="email"></label><label>Password<input id="aPass" type="password" minlength="8" required autocomplete="current-password"></label>
    <button class="action dark">${mode === 'login' ? 'Sign in' : 'Create account'}</button></form><p id="authError"></p>`);
}
function cartView() {
  const subtotal = state.cart.reduce((sum,item) => sum + Number(item.price) * Number(item.quantity), 0);
  showModal(`<small>YOUR SELECTION</small><h2>Your bag.</h2>
    <div id="cartLines">${state.cart.length ? state.cart.map(item => `<div class="line"><span>${escapeHTML(item.name)}<br>${money(item.price)} × ${item.quantity}</span><span><button data-quantity="${item.product_id}" data-change="-1">−</button> <button data-quantity="${item.product_id}" data-change="1">+</button> <button data-remove="${item.product_id}">×</button></span></div>`).join('') : '<p>Your bag is empty.</p>'}</div>
    <div class="line"><b>Subtotal</b><b>${money(subtotal)}</b></div><button class="action dark" id="goCheckout" ${!state.cart.length ? 'disabled' : ''}>Continue to checkout</button>`);
}
function scrollToShop() {
  const shop = $('#shop');
  if (!shop) return;
  shop.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
}
async function setCategory(category) {
  $('#categoryFilter').value = category;
  $('#searchInput').value = ''; state.priceCap = null;
  document.querySelectorAll('[data-quick-category]').forEach(button => button.classList.toggle('active', button.dataset.quickCategory === (category === 'All' ? 'All' : category)));
  await loadProducts();
  requestAnimationFrame(scrollToShop);
}
function clearFilters() {
  state.priceCap = null; $('#searchInput').value = ''; $('#categoryFilter').value = 'All'; $('#sortFilter').value = 'featured';
  document.querySelectorAll('[data-quick-category]').forEach(button => button.classList.toggle('active', button.dataset.quickCategory === 'All'));
  loadProducts().catch(error => toast(error.message));
}

// All click actions are delegated here so modal buttons and dynamically rendered products work.
document.addEventListener('click', async event => {
  const target = event.target;
  try {
    const quick = target.closest('[data-quick-category]');
    if (quick) { const actual = quick.dataset.quickCategory === 'All' ? 'All' : (categoryFor(quick.dataset.quickCategory) || 'All'); await setCategory(actual); history.replaceState(null, '', '#shop'); return; }
    const collection = target.closest('[data-collection]');
    if (collection) { const actual = categoryFor(collection.dataset.collection) || 'All'; await setCategory(actual); history.replaceState(null, '', '#shop'); return; }
    const cap = target.closest('[data-price-cap]');
    if (cap) { state.priceCap = Number(cap.dataset.priceCap); $('#categoryFilter').value = 'All'; $('#searchInput').value = ''; document.querySelectorAll('[data-quick-category]').forEach(button => button.classList.remove('active')); await loadProducts(); requestAnimationFrame(scrollToShop); history.replaceState(null, '', '#shop'); return; }
    if (target.id === 'clearFilters' || target.id === 'emptyClear') { clearFilters(); return; }
    if (target.id === 'cartBtn') { cartView(); return; }
    if (target.id === 'accountBtn') {
      if (!state.user) { authView(); return; }
      if (confirm('Sign out of Shopora?')) { state.user = null; state.token = null; localStorage.removeItem('shop_user'); localStorage.removeItem('shop_token'); updateAccount(); closeModal(); toast('Signed out'); }
      return;
    }
    if (target.id === 'closeModal' || target === $('#overlay')) { closeModal(); return; }
    const modeButton = target.closest('[data-mode]'); if (modeButton) { authView(modeButton.dataset.mode); return; }
    const addButton = target.closest('[data-add]');
    if (addButton) {
      const product = state.products.find(item => String(item.id) === addButton.dataset.add); if (!product) return;
      const existing = state.cart.find(item => String(item.product_id) === String(product.id));
      if (existing) existing.quantity = Math.min(Number(existing.quantity) + 1, Number(product.stock));
      else state.cart.push({ product_id: product.id, name: product.name, price: Number(product.price), quantity: 1, stock: Number(product.stock) });
      saveCart(); toast('Added to your bag'); return;
    }
    const quantityButton = target.closest('[data-quantity]');
    if (quantityButton) {
      const item = state.cart.find(entry => String(entry.product_id) === quantityButton.dataset.quantity); if (!item) return;
      item.quantity += Number(quantityButton.dataset.change);
      if (item.quantity <= 0) state.cart = state.cart.filter(entry => entry !== item); else item.quantity = Math.min(item.quantity, Number(item.stock || 99));
      saveCart(); cartView(); return;
    }
    const removeButton = target.closest('[data-remove]');
    if (removeButton) { state.cart = state.cart.filter(item => String(item.product_id) !== removeButton.dataset.remove); saveCart(); cartView(); return; }
    if (target.id === 'goCheckout') {
      if (!state.user) { authView(); toast('Sign in before checkout'); return; }
      showModal(`<small>DELIVERY DETAILS</small><h2>Checkout.</h2><form id="checkoutForm"><label>Full name<input id="shipName" required value="${escapeHTML(state.user.name)}"></label><label>Phone<input id="shipPhone" type="tel" required></label><label>Address<textarea id="shipAddress" rows="3" required></textarea></label><button class="action dark">Place order</button></form><p>Demo checkout — no real payment is collected.</p>`); return;
    }
    const deleteButton = target.closest('[data-delete]');
    if (deleteButton && confirm('Delete this product?')) { await api('/products/' + deleteButton.dataset.delete, { method: 'DELETE' }); await loadProducts(); await loadAdminProducts(); toast('Product deleted'); return; }
    const editButton = target.closest('[data-edit]');
    if (editButton) {
      const product = state.allProducts.find(item => String(item.id) === editButton.dataset.edit); if (!product) return;
      $('#productId').value = product.id; $('#pName').value = product.name; $('#pCategory').value = product.category; $('#pPrice').value = product.price; $('#pStock').value = product.stock; $('#pImage').value = product.image_url || ''; $('#pDescription').value = product.description || '';
      $('#productForm').scrollIntoView({ behavior: 'smooth', block: 'center' }); return;
    }
    const statusButton = target.closest('[data-status]');
    if (statusButton) { const id = statusButton.dataset.status; await api(`/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status: $('#status-' + id).value }) }); await loadOrders(); toast('Order status updated'); return; }
  } catch (error) { toast(error.message); }
});

document.addEventListener('submit', async event => {
  const form = event.target;
  if (form.id === 'authForm') {
    event.preventDefault();
    try {
      const mode = state.mode;
      const data = await api('/auth/' + mode, { method: 'POST', body: JSON.stringify({ name: mode === 'register' ? $('#aName').value.trim() : undefined, email: $('#aEmail').value.trim(), password: $('#aPass').value }) });
      state.user = data.user; state.token = data.token; localStorage.setItem('shop_user', JSON.stringify(state.user)); localStorage.setItem('shop_token', state.token);
      updateAccount(); closeModal(); await loadOrders(); await loadAdminProducts(); toast('Signed in successfully');
    } catch (error) { $('#authError').textContent = error.message; }
  }
  if (form.id === 'checkoutForm') {
    event.preventDefault();
    try {
      const data = await api('/orders', { method: 'POST', body: JSON.stringify({ items: state.cart.map(item => ({ product_id: item.product_id, quantity: item.quantity })), shipping_name: $('#shipName').value.trim(), phone: $('#shipPhone').value.trim(), shipping_address: $('#shipAddress').value.trim() }) });
      state.cart = []; saveCart(); closeModal(); await loadProducts(); await loadOrders(); $('#orders').classList.remove('hidden'); toast('Order #' + data.order_id + ' placed'); location.hash = '#orders';
    } catch (error) { toast(error.message); }
  }
  if (form.id === 'productForm') {
    event.preventDefault();
    try {
      const id = $('#productId').value;
      const product = { name: $('#pName').value.trim(), category: $('#pCategory').value.trim(), price: Number($('#pPrice').value), stock: Number($('#pStock').value), image_url: $('#pImage').value.trim(), description: $('#pDescription').value.trim() };
      await api('/products' + (id ? '/' + id : ''), { method: id ? 'PUT' : 'POST', body: JSON.stringify(product) });
      form.reset(); $('#productId').value = ''; await loadCategories(); await loadProducts(); await loadAdminProducts(); toast('Product saved');
    } catch (error) { toast(error.message); }
  }
});

$('#searchInput').addEventListener('input', () => { clearTimeout(window.shopSearchTimer); window.shopSearchTimer = setTimeout(() => loadProducts().catch(error => toast(error.message)), 250); });
$('#categoryFilter').addEventListener('change', () => { state.priceCap = null; loadProducts().catch(error => toast(error.message)); });
$('#sortFilter').addEventListener('change', () => loadProducts().catch(error => toast(error.message)));
$('#menuBtn').addEventListener('click', () => { const nav = $('#nav'); nav.classList.toggle('open'); $('#menuBtn').setAttribute('aria-expanded', nav.classList.contains('open')); });
$('#nav').addEventListener('click', event => { if (event.target.closest('a')) { $('#nav').classList.remove('open'); $('#menuBtn').setAttribute('aria-expanded', 'false'); } });
$('#clearProduct').addEventListener('click', () => { $('#productForm').reset(); $('#productId').value = ''; });
window.addEventListener('hashchange', renderRoute);

(async function init() {
  updateAccount(); saveCart();
  try { await loadCategories(); await loadProducts(); if (state.user) { await loadOrders(); await loadAdminProducts(); } renderRoute(); }
  catch (error) { toast(error.message); $('#productGrid').textContent = 'Could not load products. Check that the Shopora server and database are running.'; }
})();
