'use strict';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const state = {
  token: localStorage.getItem('shop_token'),
  user: null,
  cart: [],
  products: [],
  categories: [],
  authMode: 'login',
  quickCategory: 'All'
};

try { state.user = JSON.parse(localStorage.getItem('shop_user') || 'null'); } catch { state.user = null; }
try { state.cart = JSON.parse(localStorage.getItem('shop_cart') || '[]'); } catch { state.cart = []; }

const money = value => '₹' + Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const authHeaders = () => ({ 'Content-Type': 'application/json', ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}) });

async function api(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    ...options,
    headers: { ...authHeaders(), ...(options.headers || {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || 'Something went wrong.');
  return data;
}

function toast(message) {
  const element = $('#toast');
  if (!element) return;
  element.textContent = message;
  element.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => element.classList.remove('show'), 2600);
}

function saveCart() {
  localStorage.setItem('shop_cart', JSON.stringify(state.cart));
  const count = state.cart.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  $('#cartCount').textContent = count;
}

function updateAccountUI() {
  $('#accountBtn').textContent = state.user ? `Hi, ${state.user.name.split(' ')[0]}` : 'Sign in';
  $('#ordersNav').classList.toggle('hidden', !state.user);
  $('#adminNav').classList.toggle('hidden', state.user?.role !== 'admin');
  $('#admin').classList.toggle('hidden', state.user?.role !== 'admin');
}

function showModal(content) {
  $('#modalBody').innerHTML = content;
  $('#overlay').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closeModal() {
  $('#overlay').classList.add('hidden');
  document.body.style.overflow = '';
}

function categoryMatches(productCategory, quickCategory) {
  if (!quickCategory || quickCategory === 'All') return true;
  const category = String(productCategory || '').toLowerCase();
  const aliases = {
    Tech: ['tech', 'electronics', 'electronic', 'laptop', 'computer', 'audio', 'phone', 'gadget'],
    Accessories: ['accessor'],
    Home: ['home', 'living', 'decor', 'kitchen'],
    Fashion: ['fashion', 'apparel', 'clothing', 'wear', 'bag'],
    Books: ['book'],
    Fitness: ['fitness', 'sport', 'gym', 'health'],
    Stationery: ['stationery', 'stationary', 'notebook', 'paper', 'pen']
  };
  return (aliases[quickCategory] || [quickCategory.toLowerCase()]).some(term => category.includes(term));
}

function normalizeSearchText(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function productMatchesSearch(product, rawQuery) {
  const query = normalizeSearchText(rawQuery);
  if (!query) return true;

  const name = normalizeSearchText(product.name);
  const description = normalizeSearchText(product.description);
  const category = normalizeSearchText(product.category);
  const searchable = `${name} ${description} ${category}`;
  if (searchable.includes(query)) return true;

  // Match common shopping synonyms and singular/plural forms so shoppers
  // don't need to know the exact product title used by the admin.
  const synonyms = {
    headphone: ['headphone', 'headphones', 'headset', 'headsets', 'earphone', 'earphones', 'audio'],
    earbud: ['earbud', 'earbuds', 'earphone', 'earphones', 'wireless earbuds'],
    laptop: ['laptop', 'notebook', 'computer'],
    phone: ['phone', 'smartphone', 'mobile'],
    watch: ['watch', 'smartwatch'],
    bag: ['bag', 'tote', 'backpack'],
    cup: ['cup', 'mug'],
    speaker: ['speaker', 'speakers', 'bluetooth audio']
  };

  const expandedTerms = query.split(/\s+/).filter(Boolean).flatMap(term => {
    const stem = term.replace(/s$/, '');
    const group = Object.values(synonyms).find(items => items.some(item => normalizeSearchText(item) === term || normalizeSearchText(item) === stem));
    return group ? group.map(normalizeSearchText) : [stem];
  });

  // Any meaningful query term can produce a result; this supports broad
  // searches such as "headphones" even when the product is titled "Studio Audio Set".
  return expandedTerms.some(term => term.length > 1 && searchable.includes(term));
}

function renderProducts() {
  const query = ($('#searchInput').value || '').trim();
  const selectedCategory = $('#categoryFilter').value || 'All';
  const sort = $('#sortFilter').value;
  let list = state.products.filter(product => {
    return productMatchesSearch(product, query)
      && (selectedCategory === 'All' || product.category === selectedCategory)
      && categoryMatches(product.category, state.quickCategory);
  });

  if (sort === 'price-low') list.sort((a, b) => Number(a.price) - Number(b.price));
  if (sort === 'price-high') list.sort((a, b) => Number(b.price) - Number(a.price));
  if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name));

  $('#resultCount').textContent = `${list.length} ${list.length === 1 ? 'product' : 'products'} available`;
  $('#productGrid').innerHTML = list.length ? list.map((product, index) => `
    <article class="card" style="animation-delay:${Math.min(index, 8) * 45}ms">
      <div class="product-image-wrap">
        <img src="${escapeHTML(product.image_url || '')}" alt="${escapeHTML(product.name)}" loading="lazy"
          onerror="this.onerror=null;this.src='https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=900&q=80'">
        <span class="product-number">NO. ${String(index + 1).padStart(2, '0')}</span>
      </div>
      <small>${escapeHTML(product.category || 'Everyday')}</small>
      <h3>${escapeHTML(product.name)}</h3>
      <p>${escapeHTML(product.description || 'A useful find for everyday life.')}</p>
      <div class="product-card-bottom"><span class="price">${money(product.price)}</span>
        <button class="add" data-add="${product.id}" ${Number(product.stock) < 1 ? 'disabled' : ''}>${Number(product.stock) > 0 ? 'Add to bag +' : 'Sold out'}</button>
      </div>
    </article>`).join('') : `
    <div class="empty-state"><strong>No products found.</strong><p>Try another category or clear your search to see the full collection.</p><button type="button" id="emptyClear">View all products ↗</button></div>`;
}

async function loadProducts() {
  state.products = await api('/products');
  renderProducts();
  if (state.user?.role === 'admin') renderAdminProducts();
}

async function loadCategories() {
  state.categories = await api('/categories');
  $('#categoryFilter').innerHTML = '<option value="All">All categories</option>' + state.categories
    .map(category => `<option value="${escapeHTML(category)}">${escapeHTML(category)}</option>`).join('');
}

function setQuickCategory(category) {
  state.quickCategory = category;
  $('#categoryFilter').value = 'All';
  $$('.category-tile').forEach(button => button.classList.toggle('active', button.dataset.quickCategory === category));
  renderProducts();
  $('#shop').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderCart() {
  const subtotal = state.cart.reduce((sum, item) => sum + Number(item.price) * Number(item.quantity), 0);
  showModal(`
    <small>YOUR SELECTION</small><h2>Your bag.</h2>
    <div class="cart-items">${state.cart.length ? state.cart.map(item => `
      <div class="line"><span><b>${escapeHTML(item.name)}</b><br>${money(item.price)} × ${item.quantity}</span>
        <span><button data-qty="${item.product_id}" data-change="-1" aria-label="Decrease quantity">−</button>
        <button data-qty="${item.product_id}" data-change="1" aria-label="Increase quantity">+</button>
        <button data-remove="${item.product_id}" aria-label="Remove item">×</button></span></div>`).join('') : '<p>Your bag is empty. Find something useful in the collection.</p>'}</div>
    <div class="line"><b>Subtotal</b><b>${money(subtotal)}</b></div>
    <button class="action dark" id="goCheckout" ${state.cart.length ? '' : 'disabled'}>Continue to checkout ↗</button>
    <p class="modal-note">Demo checkout — no real payment is collected.</p>`);
}

function renderAuth(mode = 'login') {
  state.authMode = mode;
  showModal(`
    <small>YOUR SHOPORA ACCOUNT</small><h2>${mode === 'login' ? 'Welcome back.' : 'Create account.'}</h2>
    <div class="tabs"><button type="button" data-auth-mode="login">Sign in</button><button type="button" data-auth-mode="register">Register</button></div>
    <form id="authForm">${mode === 'register' ? '<label>Your name<input id="authName" autocomplete="name" required></label>' : ''}
      <label>Email address<input id="authEmail" type="email" autocomplete="email" required></label>
      <label>Password<input id="authPassword" type="password" minlength="8" autocomplete="current-password" required></label>
      <button class="action dark">${mode === 'login' ? 'Sign in' : 'Create account'}</button></form><p id="authError" role="alert"></p>`);
}

function renderCheckout() {
  if (!state.user) { renderAuth('login'); toast('Sign in before checkout.'); return; }
  showModal(`
    <small>DELIVERY DETAILS</small><h2>Checkout.</h2>
    <form id="checkoutForm">
      <label>Full name<input id="shipName" value="${escapeHTML(state.user.name)}" required></label>
      <label>Phone number<input id="shipPhone" type="tel" required></label>
      <label>Delivery address<textarea id="shipAddress" required></textarea></label>
      <button class="action dark">Place order · ${money(state.cart.reduce((sum, item) => sum + item.price * item.quantity, 0))}</button>
    </form><p class="modal-note">Demo checkout — no real payment is collected.</p>`);
}

async function loadOrders() {
  if (!state.user) return;
  const orders = await api('/orders');
  $('#ordersList').innerHTML = orders.length ? orders.map(order => `
    <article class="order"><div><small>ORDER #${order.id} · ${new Date(order.created_at).toLocaleDateString('en-IN')}</small>
      <h3>${order.items.length} ${order.items.length === 1 ? 'item' : 'items'} ordered</h3>
      <div class="order-items">${order.items.map(item => `<div class="line"><span>${escapeHTML(item.product_name)} × ${item.quantity}</span><span>${money(item.unit_price)} each</span><b>${money(Number(item.unit_price) * Number(item.quantity))}</b></div>`).join('')}</div>
      <p class="order-delivery">Deliver to: ${escapeHTML(order.shipping_name || state.user.name)} · ${escapeHTML(order.phone || '')}</p>
    </div><div class="order-summary"><span class="order-status">${escapeHTML(order.status)}</span><small>ORDER TOTAL</small><strong>${money(order.total)}</strong></div></article>`).join('') : '<div class="empty-state"><strong>No orders yet.</strong><p>Your orders will appear here after checkout.</p><a href="#shop">Explore the collection ↗</a></div>';

  if (state.user.role === 'admin') {
    $('#adminOrders').innerHTML = orders.length ? orders.map(order => `
      <div class="row"><span><b>Order #${order.id}</b> · ${escapeHTML(order.customer_name || order.shipping_name)} · ${money(order.total)}<br><small>${order.items.map(item => `${escapeHTML(item.product_name)} × ${item.quantity}`).join(', ')}</small></span>
      <span><select id="status-${order.id}"><option>Placed</option><option>Processing</option><option>Shipped</option><option>Delivered</option><option>Cancelled</option></select><button data-save-status="${order.id}">Save</button></span></div>`).join('') : '<p>No orders to manage yet.</p>';
    orders.forEach(order => { const select = $(`#status-${order.id}`); if (select) select.value = order.status; });
  }
}

async function renderAdminProducts() {
  if (state.user?.role !== 'admin') return;
  const products = await api('/products');
  $('#adminProducts').innerHTML = products.length ? products.map(product => `
    <div class="row"><span><b>${escapeHTML(product.name)}</b> · ${money(product.price)} · Stock ${product.stock}</span>
      <span><button data-edit-product="${product.id}">Edit</button><button data-delete-product="${product.id}">Delete</button></span></div>`).join('') : '<p>No products added yet.</p>';
}

function resetProductForm() {
  $('#productForm').reset();
  $('#productId').value = '';
}

function logout() {
  state.user = null;
  state.token = null;
  localStorage.removeItem('shop_user');
  localStorage.removeItem('shop_token');
  updateAccountUI();
  $('#ordersList').innerHTML = '';
  toast('Signed out.');
}

// Header and category controls
$('#cartBtn').addEventListener('click', renderCart);
$('#accountBtn').addEventListener('click', () => state.user ? (confirm('Sign out of Shopora?') && logout()) : renderAuth('login'));
$('#menuBtn').addEventListener('click', () => $('#nav').classList.toggle('menu-open'));
let searchGridMinHeight = 0;

function renderSearchResultsWithoutJump() {
  const grid = $('#productGrid');
  const shop = $('#shop');
  const scrollY = window.scrollY;

  // Filtering can make the product grid shorter. Keep its original height
  // while a search is active so the browser cannot pull the page upwards.
  if (grid && !searchGridMinHeight) {
    searchGridMinHeight = Math.ceil(grid.getBoundingClientRect().height);
  }
  if (grid && searchGridMinHeight) grid.style.minHeight = `${searchGridMinHeight}px`;
  if (shop) shop.style.overflowAnchor = 'none';

  renderProducts();
  window.scrollTo(0, scrollY);
  requestAnimationFrame(() => {
    window.scrollTo(0, scrollY);
    requestAnimationFrame(() => {
      window.scrollTo(0, scrollY);
      if (shop) shop.style.overflowAnchor = '';
    });
  });
}

function syncSearchInputs(value, source) {
  const query = value || '';
  // Do not rewrite the field being typed in; doing so can disturb its caret.
  if (source !== 'shop') $('#searchInput').value = query;
  if (source !== 'header') $('#headerSearch').value = query;
  if (query.trim()) {
    // A fresh search should not remain trapped inside a previously selected category.
    state.quickCategory = 'All';
    $('#categoryFilter').value = 'All';
    $$('.category-tile').forEach(button => button.classList.toggle('active', button.dataset.quickCategory === 'All'));
    renderSearchResultsWithoutJump();
  } else {
    const grid = $('#productGrid');
    if (grid) grid.style.minHeight = '';
    searchGridMinHeight = 0;
    renderProducts();
  }
}

$('#searchInput').addEventListener('input', event => syncSearchInputs(event.target.value, 'shop'));
$('#headerSearch').addEventListener('input', event => syncSearchInputs(event.target.value, 'header'));
$('#categoryFilter').addEventListener('change', () => { state.quickCategory = 'All'; $$('.category-tile').forEach(button => button.classList.toggle('active', button.dataset.quickCategory === 'All')); renderProducts(); });
$('#sortFilter').addEventListener('change', renderProducts);

// Prevent Backspace from triggering browser navigation when the search is empty
// (or when focus is not inside an editable field). This can look like the page
// suddenly jumps/scrolls to the previous position. Keep normal text deletion intact.
document.addEventListener('keydown', event => {
  if (event.key !== 'Backspace') return;

  const target = event.target;
  const isEditable = target instanceof HTMLElement && (
    target.isContentEditable ||
    target.matches('textarea, input:not([type]), input[type="text"], input[type="search"], input[type="email"], input[type="password"], input[type="tel"], input[type="url"], input[type="number"]')
  );

  if (!isEditable || (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) && target.value.length === 0) {
    event.preventDefault();
  }
}, true);

// Header search filters products in place. Do not move the page when Enter is pressed.
$('#headerSearch').addEventListener('keydown', event => {
  if (event.key === 'Enter') event.preventDefault();
});

// Delegated interactions for dynamic elements
 document.addEventListener('click', async event => {
  const target = event.target;
  try {
    const quick = target.closest('[data-quick-category]');
    if (quick) { setQuickCategory(quick.dataset.quickCategory); return; }
    const cap = target.closest('[data-price-cap]');
    if (cap) { $('#searchInput').value = ''; $('#headerSearch').value = ''; state.quickCategory = 'All'; $('#categoryFilter').value = 'All'; $$('.category-tile').forEach(button => button.classList.toggle('active', button.dataset.quickCategory === 'All')); renderProducts(); $$('#productGrid .card').forEach(card => { const priceText = $('.price', card)?.textContent || ''; const price = Number(priceText.replace(/[^0-9.]/g, '')); card.classList.toggle('hidden', price > Number(cap.dataset.priceCap)); }); $('#shop').scrollIntoView({ behavior: 'smooth' }); return; }
    if (target.closest('#clearFilters') || target.id === 'emptyClear') { $('#searchInput').value = ''; $('#headerSearch').value = ''; $('#categoryFilter').value = 'All'; $('#sortFilter').value = 'featured'; setQuickCategory('All'); return; }

    const add = target.closest('[data-add]');
    if (add) {
      const product = state.products.find(item => String(item.id) === add.dataset.add);
      if (!product) throw new Error('Product details could not be found.');
      const existing = state.cart.find(item => String(item.product_id) === String(product.id));
      if (existing) { if (existing.quantity >= Number(product.stock)) throw new Error('No more stock available.'); existing.quantity += 1; }
      else state.cart.push({ product_id: product.id, name: product.name, price: Number(product.price), quantity: 1, stock: Number(product.stock) });
      saveCart(); toast(`${product.name} added to your bag.`); return;
    }

    const qty = target.closest('[data-qty]');
    if (qty) {
      const item = state.cart.find(entry => String(entry.product_id) === qty.dataset.qty);
      if (item) { const next = item.quantity + Number(qty.dataset.change); if (next < 1) state.cart = state.cart.filter(entry => entry !== item); else if (next <= item.stock) item.quantity = next; else toast('Available stock limit reached.'); }
      saveCart(); renderCart(); return;
    }
    const remove = target.closest('[data-remove]');
    if (remove) { state.cart = state.cart.filter(item => String(item.product_id) !== remove.dataset.remove); saveCart(); renderCart(); return; }

    if (target.id === 'closeModal' || target.id === 'overlay') { closeModal(); return; }
    if (target.id === 'goCheckout') { renderCheckout(); return; }
    const authMode = target.closest('[data-auth-mode]');
    if (authMode) { renderAuth(authMode.dataset.authMode); return; }

    const edit = target.closest('[data-edit-product]');
    if (edit) {
      const product = state.products.find(item => String(item.id) === edit.dataset.editProduct) || (await api('/products')).find(item => String(item.id) === edit.dataset.editProduct);
      if (!product) throw new Error('Product not found.');
      $('#productId').value = product.id; $('#pName').value = product.name; $('#pCategory').value = product.category;
      $('#pPrice').value = product.price; $('#pStock').value = product.stock; $('#pImage').value = product.image_url || ''; $('#pDescription').value = product.description || '';
      $('#productForm').scrollIntoView({ behavior: 'smooth', block: 'center' }); toast('Product loaded for editing.'); return;
    }
    const removeProduct = target.closest('[data-delete-product]');
    if (removeProduct && confirm('Delete this product?')) { await api(`/products/${removeProduct.dataset.deleteProduct}`, { method: 'DELETE' }); await loadProducts(); toast('Product deleted.'); return; }

    const saveStatus = target.closest('[data-save-status]');
    if (saveStatus) { const id = saveStatus.dataset.saveStatus; await api(`/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status: $(`#status-${id}`).value }) }); await loadOrders(); toast('Order status updated.'); return; }
  } catch (error) { toast(error.message); }
});

// Forms
 document.addEventListener('submit', async event => {
  const form = event.target;
  if (form.id === 'authForm') {
    event.preventDefault();
    const mode = state.authMode;
    try {
      const result = await api(`/auth/${mode}`, { method: 'POST', body: JSON.stringify({
        name: mode === 'register' ? $('#authName').value.trim() : undefined,
        email: $('#authEmail').value.trim(), password: $('#authPassword').value
      }) });
      state.user = result.user; state.token = result.token;
      localStorage.setItem('shop_user', JSON.stringify(state.user)); localStorage.setItem('shop_token', state.token);
      updateAccountUI(); closeModal(); await loadOrders(); await renderAdminProducts(); toast('Welcome to Shopora.');
    } catch (error) { $('#authError').textContent = error.message; }
  }

  if (form.id === 'checkoutForm') {
    event.preventDefault();
    try {
      const result = await api('/orders', { method: 'POST', body: JSON.stringify({
        items: state.cart.map(item => ({ product_id: item.product_id, quantity: item.quantity })),
        shipping_name: $('#shipName').value.trim(), phone: $('#shipPhone').value.trim(), shipping_address: $('#shipAddress').value.trim()
      }) });
      state.cart = []; saveCart(); closeModal(); await loadProducts(); await loadOrders();
      $('#orders').classList.remove('hidden'); location.hash = '#orders'; toast(`Order #${result.order_id} placed successfully.`);
    } catch (error) { toast(error.message); }
  }

  if (form.id === 'productForm') {
    event.preventDefault();
    try {
      const id = $('#productId').value;
      const product = { name: $('#pName').value.trim(), category: $('#pCategory').value.trim(), price: Number($('#pPrice').value), stock: Number($('#pStock').value), image_url: $('#pImage').value.trim(), description: $('#pDescription').value.trim() };
      await api(`/products${id ? `/${id}` : ''}`, { method: id ? 'PUT' : 'POST', body: JSON.stringify(product) });
      resetProductForm(); await loadProducts(); await renderAdminProducts(); toast(id ? 'Product updated.' : 'Product added.');
    } catch (error) { toast(error.message); }
  }
});

$('#clearProduct').addEventListener('click', resetProductForm);
$('#overlay').addEventListener('click', event => { if (event.target === $('#overlay')) closeModal(); });
document.addEventListener('keydown', event => { if (event.key === 'Escape') closeModal(); });

(async function init() {
  saveCart(); updateAccountUI();
  try {
    await loadCategories();
    await loadProducts();
    if (state.user) { await loadOrders(); await renderAdminProducts(); }
  } catch (error) { toast(error.message); console.error(error); }
})();
