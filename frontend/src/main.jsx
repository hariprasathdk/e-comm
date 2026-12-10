import React, { useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowDown, ArrowLeft, ArrowRight, Check, ChevronDown, Heart, Menu, Package, Plus, Search, ShoppingBag, Sparkles, UserRound, X } from 'lucide-react'
import './styles.css'

const API = import.meta.env.VITE_API_URL || ''
const money = (amount) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(amount || 0))

function App() {
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [cart, setCart] = useState([])
  const [orders, setOrders] = useState([])
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem('shopstack-user') || 'null'))
  const [token, setToken] = useState(() => localStorage.getItem('shopstack-token') || '')
  const [category, setCategory] = useState('All goods')
  const [query, setQuery] = useState('')
  const [modal, setModal] = useState('')
  const [selected, setSelected] = useState(null)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [adminProducts, setAdminProducts] = useState([])
  const [adminOrders, setAdminOrders] = useState([])

  async function request(path, options = {}) {
    const response = await fetch(`${API}/api${path}`, { ...options, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers } })
    if (response.status === 204) return null
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(data.detail || 'Something went wrong. Please try again.')
    return data
  }

  async function refreshCatalog() {
    const [p, c] = await Promise.all([request('/products?limit=100'), request('/categories')])
    setProducts(p); setCategories(c)
  }
  async function refreshCart() { if (token) setCart(await request('/cart')); else setCart([]) }
  useEffect(() => { refreshCatalog().catch((e) => setNotice(e.message)) }, [])
  useEffect(() => { refreshCart().catch(() => {}) }, [token])
  useEffect(() => { if (!notice) return; const t = setTimeout(() => setNotice(''), 3600); return () => clearTimeout(t) }, [notice])

  const visibleProducts = useMemo(() => products.filter((p) => (category === 'All goods' || p.category?.name === category) && (!query || `${p.name} ${p.description}`.toLowerCase().includes(query.toLowerCase()))), [products, category, query])
  const cartCount = cart.reduce((sum, line) => sum + line.quantity, 0)
  const subtotal = cart.reduce((sum, line) => sum + Number(line.product.price) * line.quantity, 0)

  async function addToCart(product) {
    if (!token) { setSelected(product); setModal('auth'); setNotice('Sign in or create an account to add items to your bag.'); return }
    try { setCart(await request('/cart', { method: 'POST', body: JSON.stringify({ product_id: product.id, quantity: 1 }) })); setNotice(`${product.name} added to your bag.`) }
    catch (e) { setNotice(e.message) }
  }
  async function changeQuantity(line, quantity) {
    try { if (quantity) setCart(await request(`/cart/${line.id}`, { method: 'PATCH', body: JSON.stringify({ quantity }) })); else { await request(`/cart/${line.id}`, { method: 'DELETE' }); await refreshCart() } }
    catch (e) { setNotice(e.message) }
  }
  async function submitAuth(event) {
    event.preventDefault(); setBusy(true)
    const form = new FormData(event.currentTarget)
    const isRegister = form.get('mode') === 'register'
    try {
      if (isRegister) await request('/auth/register', { method: 'POST', body: JSON.stringify({ email: form.get('email'), full_name: form.get('name'), password: form.get('password') }) })
      const result = await request('/auth/login', { method: 'POST', body: JSON.stringify({ email: form.get('email'), password: form.get('password') }) })
      localStorage.setItem('shopstack-token', result.access_token); localStorage.setItem('shopstack-user', JSON.stringify(result.user)); setToken(result.access_token); setUser(result.user); setModal(''); setNotice(`Welcome, ${result.user.full_name.split(' ')[0]}.`)
    } catch (e) { setNotice(e.message) } finally { setBusy(false) }
  }
  function signOut() { localStorage.removeItem('shopstack-token'); localStorage.removeItem('shopstack-user'); setToken(''); setUser(null); setCart([]); setModal(''); setNotice('You have signed out.') }
  async function openOrders() { try { setOrders(await request('/orders')); setModal('orders') } catch (e) { setNotice(e.message) } }
  async function openAdmin() { try { const [p, o] = await Promise.all([request('/admin/products'), request('/orders/admin')]); setAdminProducts(p); setAdminOrders(o); setModal('admin') } catch (e) { setNotice(e.message) } }
  async function saveProduct(event) {
    event.preventDefault(); const target = event.currentTarget; const form = new FormData(target); const id = form.get('id')
    const payload = { name: form.get('name'), slug: form.get('slug'), description: form.get('description'), price: Number(form.get('price')), image_url: form.get('image_url'), stock: Number(form.get('stock')), category_id: Number(form.get('category_id')) || null, active: true }
    try { await request(id ? `/admin/products/${id}` : '/admin/products', { method: id ? 'PUT' : 'POST', body: JSON.stringify(payload) }); await refreshCatalog(); const p = await request('/admin/products'); setAdminProducts(p); target.reset(); setNotice('Product saved.') }
    catch (e) { setNotice(e.message) }
  }
  function editProduct(product) {
    const form = document.querySelector('#admin-product-form')
    form.elements.id.value = product.id
    for (const key of ['name', 'slug', 'description', 'price', 'image_url', 'stock', 'category_id']) form.elements[key].value = product[key] ?? ''
    form.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
  async function removeProduct(product) {
    if (!window.confirm(`Hide “${product.name}” from the storefront?`)) return
    try { await request(`/admin/products/${product.id}`, { method: 'DELETE' }); await refreshCatalog(); setAdminProducts(await request('/admin/products')); setNotice('Product hidden from the storefront.') }
    catch (e) { setNotice(e.message) }
  }
  async function saveCategory(event) {
    event.preventDefault(); const target = event.currentTarget; const form = new FormData(target); const id = form.get('id')
    const payload = { name: form.get('name'), slug: form.get('slug'), description: form.get('description') || null }
    try { await request(id ? `/categories/${id}` : '/categories', { method: id ? 'PUT' : 'POST', body: JSON.stringify(payload) }); await refreshCatalog(); setNotice('Category saved.'); target.reset() }
    catch (e) { setNotice(e.message) }
  }
  async function removeCategory(category) {
    if (!window.confirm(`Delete the “${category.name}” category?`)) return
    try { await request(`/categories/${category.id}`, { method: 'DELETE' }); await refreshCatalog(); setNotice('Category deleted.') }
    catch (e) { setNotice(e.message) }
  }
  function editCategory(category) {
    const form = document.querySelector('#admin-category-form')
    form.elements.id.value = category.id; form.elements.name.value = category.name; form.elements.slug.value = category.slug; form.elements.description.value = category.description || ''
    form.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
  async function setOrderStatus(order, status) { try { const updated = await request(`/orders/${order.id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }); setAdminOrders((all) => all.map((item) => item.id === updated.id ? updated : item)); setNotice(`Order #${order.id} updated.`) } catch (e) { setNotice(e.message) } }
  async function checkout(event) {
    event.preventDefault(); setBusy(true); const form = new FormData(event.currentTarget)
    const payload = Object.fromEntries(['shipping_name', 'shipping_address', 'shipping_city', 'shipping_postal_code', 'shipping_country'].map((key) => [key, form.get(key)]))
    try { await request('/orders', { method: 'POST', body: JSON.stringify(payload) }); setCart([]); await refreshCatalog(); setModal(''); setNotice('Order placed. Thank you for shopping with us!') }
    catch (e) { setNotice(e.message) } finally { setBusy(false) }
  }

  return <>
    <div className="announcement"><Sparkles size={13}/> A little something good for your everyday <span>— free shipping over $75</span></div>
    <header className="header">
      <button className="icon-button mobile-menu" aria-label="Open menu"><Menu/></button>
      <nav className="left-nav"><a href="#shop">Shop</a><a href="#story">Our story</a><a href="#journal">The journal</a></nav>
      <a className="wordmark" href="#top">good things<span>®</span></a>
      <div className="header-actions"><button className="search-action" onClick={() => document.querySelector('#search')?.focus()}><Search size={17}/><span>Search</span></button>{user ? <button className="icon-button account" title={user.full_name} onClick={openOrders}><UserRound size={18}/></button> : <button className="icon-button account" aria-label="Sign in" onClick={() => setModal('auth')}><UserRound size={18}/></button>}<button className="bag-button" onClick={() => setModal('cart')}><ShoppingBag size={18}/><span>Bag</span><b>{cartCount}</b></button></div>
    </header>
    <main id="top">
      <section className="hero">
        <img className="hero-image" src="https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=2200&q=90" alt="Thoughtfully arranged everyday essentials" />
        <div className="hero-shade"/><div className="hero-copy"><p className="eyebrow light">A slower kind of shopping</p><h1>Good things,<br/><em>well chosen.</em></h1><p>Everyday favorites, made to feel like anything but ordinary.</p><a className="light-cta" href="#shop">Meet your new favorites <ArrowRight size={16}/></a></div>
        <span className="hero-caption">THE EVERYDAY EDIT — NO. 04</span><span className="hero-counter">01 <i/> 04</span>
      </section>
      <section className="intro" id="story"><p className="eyebrow">Fewer, better things</p><h2>Useful, lovely, and made<br/>to <em>stay a little longer.</em></h2><p>Small upgrades for the everyday. Thoughtfully picked, easy to love.</p></section>
      <section className="shop-section" id="shop">
        <div className="section-head"><div><p className="eyebrow">The good stuff</p><h2>Meet your <em>new favorites.</em></h2></div><div className="shop-tools"><label className="search-box"><Search size={16}/><input id="search" placeholder="Find something lovely" value={query} onChange={(e) => setQuery(e.target.value)}/></label><button className="filter-button">Filter <ChevronDown size={15}/></button></div></div>
        <div className="categories"><button className={category === 'All goods' ? 'active' : ''} onClick={() => setCategory('All goods')}>All goods <span>{products.length}</span></button>{categories.map((c) => <button className={category === c.name ? 'active' : ''} key={c.id} onClick={() => setCategory(c.name)}>{c.name}</button>)}<a href="#shop" className="view-all">View all goods <ArrowRight size={14}/></a></div>
        <div className="product-grid">{visibleProducts.map((p, i) => <article className="product-card" key={p.id}><button className="product-image" onClick={() => { setSelected(p); setModal('detail') }}><img src={p.image_url || 'https://images.unsplash.com/photo-1490312278390-ab64016e0aa9?auto=format&fit=crop&w=900&q=80'} alt={p.name}/><span className="product-tag">{i === 0 ? 'A GOOD PLACE TO START' : p.category?.name || 'THOUGHTFULLY PICKED'}</span></button><button className="favorite" aria-label="Save favorite"><Heart size={17}/></button><div className="product-meta"><div><button className="product-title" onClick={() => { setSelected(p); setModal('detail') }}>{p.name}</button><p>{p.category?.name || 'Everyday goods'}</p></div><strong>{money(p.price)}</strong></div><button className="quick-add" onClick={() => addToCart(p)} disabled={p.stock < 1}>{p.stock > 0 ? <><Plus size={14}/> Add to bag</> : 'Sold out'}</button></article>)}</div>
        {visibleProducts.length === 0 && <div className="empty-products">No good things found. Try another search.</div>}
        <div className="load-more"><button onClick={() => { setCategory('All goods'); setQuery('') }}>You’ve seen all the good things <Check size={14}/></button></div>
      </section>
      <section className="quote-band" id="journal"><span>✳</span><p>“The best things are the ones you reach for, every single day.”</p><small>A NOTE FROM OUR FOUNDER</small></section>
      <section className="newsletter"><div><p className="eyebrow">Notes from the nice side</p><h2>A little good<br/><em>in your inbox.</em></h2><p>New finds, thoughtful reads, and the occasional little treat.</p></div><form onSubmit={(e) => { e.preventDefault(); setNotice('You’re on the list. Look out for a little good soon!'); e.currentTarget.reset() }}><label htmlFor="newsletter-email">Your email address</label><div className="email-submit"><input id="newsletter-email" required type="email" placeholder="you@example.com"/><button aria-label="Subscribe"><ArrowRight size={19}/></button></div><small>By joining, you agree to receive the occasional good thing from us.</small></form></section>
    </main>
    <footer><a className="wordmark footer-mark" href="#top">good things<span>®</span></a><div className="footer-links"><a href="#shop">Shop</a><a href="#story">Our story</a><a href="#journal">Journal</a>{user?.is_admin && <button onClick={openAdmin}>Store admin</button>}{user && <button onClick={openOrders}>Your orders</button>}{user && <button onClick={signOut}>Sign out</button>}</div><small>© 2025 Good Things Co. Made for the everyday.</small></footer>
    {notice && <div className="toast" role="status">{notice}<button onClick={() => setNotice('')}><X size={15}/></button></div>}
    {modal && <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) setModal('') }}><section className={`drawer ${modal === 'auth' || modal === 'detail' ? 'center-modal' : ''}`}>
      <div className="drawer-head"><span>{modal === 'cart' ? 'Your bag' : modal === 'checkout' ? 'Shipping details' : modal === 'auth' ? 'Welcome to the good side' : modal === 'orders' ? 'Your orders' : modal === 'admin' ? 'Store admin' : selected?.name}</span><button className="icon-button" onClick={() => setModal('')} aria-label="Close"><X/></button></div>
      {modal === 'cart' && <div className="drawer-content">{cart.length ? <>{cart.map((line) => <div className="cart-line" key={line.id}><img src={line.product.image_url} alt=""/><div className="cart-line-info"><b>{line.product.name}</b><span>{money(line.product.price)}</span><div className="qty"><button onClick={() => changeQuantity(line, Math.max(1, line.quantity - 1))}>−</button><span>{line.quantity}</span><button onClick={() => changeQuantity(line, Math.min(line.quantity + 1, line.product.stock))}>+</button></div></div><button className="remove" onClick={() => changeQuantity(line, 0)}>Remove</button></div>)}<div className="cart-total"><span>Subtotal</span><b>{money(subtotal)}</b></div><p className="shipping-note">{subtotal >= 75 ? 'Your order ships free.' : `You’re ${money(75 - subtotal)} away from free shipping.`}</p><button className="primary-button" onClick={() => setModal('checkout')}>Continue to checkout <ArrowRight size={16}/></button></> : <div className="empty-state"><ShoppingBag/><h3>Your bag is taking a little break.</h3><p>Let’s find it something good.</p><button className="primary-button" onClick={() => setModal('')}>Explore the shop</button></div>}</div>}
      {modal === 'checkout' && <form className="drawer-content form-stack" onSubmit={checkout}><p className="muted">A few details and your good things will be on their way.</p>{[['shipping_name','Full name','text'],['shipping_address','Street address','text'],['shipping_city','City','text'],['shipping_postal_code','Postal code','text'],['shipping_country','Country','text']].map(([name,label,type]) => <label key={name}>{label}<input required name={name} type={type}/></label>)}<div className="cart-total"><span>Total due at delivery</span><b>{money(subtotal)}</b></div><button className="primary-button" disabled={busy}>{busy ? 'Placing order…' : 'Place order'} <ArrowRight size={16}/></button><small className="muted">Demo checkout creates an order; no payment is collected.</small></form>}
      {modal === 'auth' && <form className="drawer-content form-stack" onSubmit={submitAuth}><p className="muted">Sign in to save your bag and keep track of your orders.</p><label className="toggle-auth"><span>Sign in / Create account</span><select name="mode"><option value="login">Sign in</option><option value="register">Create account</option></select></label><label>Full name <small>(needed for a new account)</small><input name="name" minLength="2" placeholder="Your name"/></label><label>Email address<input required name="email" type="email" autoComplete="email"/></label><label>Password<input required name="password" type="password" minLength="8" autoComplete="current-password"/></label><button className="primary-button" disabled={busy}>{busy ? 'One moment…' : 'Continue'} <ArrowRight size={16}/></button><small className="muted">Passwords need at least 8 characters.</small></form>}
      {modal === 'detail' && selected && <div className="drawer-content detail-content"><img src={selected.image_url} alt={selected.name}/><p className="eyebrow">{selected.category?.name || 'GOOD THINGS'}</p><h2>{selected.name}</h2><p>{selected.description}</p><strong>{money(selected.price)}</strong><button className="primary-button" onClick={() => addToCart(selected)}>Add to bag <ArrowRight size={16}/></button><button className="text-button" onClick={() => setModal('')}>Keep looking</button></div>}
      {modal === 'orders' && <div className="drawer-content">{orders.length ? orders.map((order) => <article className="order-card" key={order.id}><div><b>Order #{order.id}</b><span className={`status status-${order.status}`}>{order.status}</span></div><small>{new Date(order.created_at).toLocaleDateString()}</small><p>{order.items.map((item) => `${item.quantity} × ${item.product_name}`).join(' · ')}</p><strong>{money(order.total)}</strong></article>) : <div className="empty-state"><Package/><h3>No orders yet.</h3><p>Your good things will show up here.</p></div>}{user?.is_admin && <button className="primary-button" onClick={openAdmin}>Open store admin</button>}</div>}
      {modal === 'admin' && <div className="drawer-content admin-content"><p className="eyebrow">CATALOG</p><form id="admin-product-form" className="form-stack compact" onSubmit={saveProduct}><h3>Add or edit a product</h3><input type="hidden" name="id"/><input name="name" placeholder="Product name" required/><input name="slug" placeholder="url-friendly-slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*"/><textarea name="description" placeholder="Short description"/><div className="two-fields"><input name="price" type="number" min="0.01" step="0.01" placeholder="Price" required/><input name="stock" type="number" min="0" placeholder="Stock" required/></div><input name="image_url" type="url" placeholder="Image URL"/>{categories.length > 0 && <select name="category_id"><option value="">No category</option>{categories.map((c) => <option value={c.id} key={c.id}>{c.name}</option>)}</select>}<button className="primary-button"><Plus size={16}/> Save product</button></form><div className="admin-list"><h3>Products ({adminProducts.length})</h3>{adminProducts.map((p) => <div key={p.id}><span>{p.name} <small>· {p.stock} in stock</small></span><span className="admin-row-actions"><b>{money(p.price)}</b><button onClick={() => editProduct(p)}>Edit</button><button onClick={() => removeProduct(p)}>Hide</button></span></div>)}</div><form id="admin-category-form" className="form-stack compact admin-category-form" onSubmit={saveCategory}><h3>Add or edit a category</h3><input type="hidden" name="id"/><input name="name" placeholder="Category name" required/><input name="slug" placeholder="url-friendly-slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*"/><input name="description" placeholder="Short description"/><button className="primary-button"><Plus size={16}/> Save category</button></form><div className="admin-list"><h3>Categories ({categories.length})</h3>{categories.map((c) => <div key={c.id}><span>{c.name} <small>· {c.slug}</small></span><span className="admin-row-actions"><button onClick={() => editCategory(c)}>Edit</button><button onClick={() => removeCategory(c)}>Delete</button></span></div>)}</div><div className="admin-list"><h3>Orders ({adminOrders.length})</h3>{adminOrders.map((o) => <div key={o.id}><span>#{o.id} · {money(o.total)}</span><select value={o.status} onChange={(e) => setOrderStatus(o, e.target.value)}>{['pending','processing','shipped','delivered','cancelled'].map((s) => <option key={s}>{s}</option>)}</select></div>)}</div></div>}
    </section></div>}
  </>
}

createRoot(document.getElementById('root')).render(<React.StrictMode><App/></React.StrictMode>)

