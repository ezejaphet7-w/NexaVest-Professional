
import React, { useEffect, useState, useRef } from 'react';

const API = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') ? 'http://localhost:5000/api' : 'https://nexavest-api.onrender.com/api';

async function request(path, options = {}) {
  const token = sessionStorage.getItem('nexavest_token');
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || 'Something went wrong.');
  return data;
}

function money(value, asset = 'USD') {
  const number = Number(value || 0);

  if (asset === 'USD') {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 2
    }).format(number);
  }

  return `${number.toLocaleString('en-US', {
    maximumFractionDigits: 8
  })} ${asset}`;
}

function date(value) {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString();
}

function Brand({ small = false }) {
  return (
    <div className={`brand ${small ? 'brand-small' : ''}`}>
      <div className="brand-mark">N</div>
      <span>Nexa<strong>Vest</strong><i>.</i></span>
    </div>
  );
}

function Empty({
  title = 'Nothing here yet',
  message = 'Your information will appear here.'
}) {
  return (
    <div className="empty-state">
      <span>◇</span>
      <b>{title}</b>
      <p>{message}</p>
    </div>
  );
}

function Alert({ message, success }) {
  if (!message) return null;
  return <div className={success ? 'success-alert' : 'alert'}>{message}</div>;
}

function Status({ value }) {
  const status = String(value || 'pending').toLowerCase();
  return <span className={`state ${status}`}>{status}</span>;
}

function Stat({ label, value, icon, note }) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <span>{label}</span>
        <i>{icon || '◈'}</i>
      </div>
      <strong>{value}</strong>
      <small>{note || 'Account overview'}</small>
    </div>
  );
}

function Auth({ onLogin }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: ''
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  function update(event) {
    setForm({ ...form, [event.target.name]: event.target.value });
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      const path = mode === 'login' ? '/auth/login' : '/auth/register';
      const payload = mode === 'login'
        ? {
            identifier: form.email,
            email: form.email,
            password: form.password
          }
        : form;

      const data = await request(path, {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      if (!data.token) {
        throw new Error('The server did not return a login token.');
      }

      sessionStorage.setItem('nexavest_token', data.token);
      sessionStorage.setItem('nexavest_user', JSON.stringify(data.user));
      onLogin(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-shell">
      <section className="auth-art">
        <Brand />
        <div className="art-copy">
          <div className="eyebrow">A SMARTER FINANCIAL FUTURE</div>
          <h1>Build your future with <em>confidence.</em></h1>
          <p>
            Access your investment account, manage your portfolio and keep
            track of your financial activity in one place.
          </p>
          <div className="art-stats">
            <div><b>Secure</b><span>Account access</span></div>
            <div><b>Simple</b><span>Account management</span></div>
            <div><b>Global</b><span>Worldwide access</span></div>
          </div>
        </div>
        <div className="art-foot">
          <span>NEXAVEST FINANCIAL PLATFORM</span>
          <span>© {new Date().getFullYear()} NEXAVEST</span>
        </div>
      </section>

      <section className="auth-main">
        <div className="auth-mobile-brand"><Brand small /></div>
        <div className="auth-card">
          <div className="eyebrow green">
            {mode === 'login' ? 'WELCOME BACK' : 'GET STARTED'}
          </div>
          <h2>
            {mode === 'login' ? 'Sign in to NexaVest' : 'Create your account'}
          </h2>
          <p className="muted">
            {mode === 'login'
              ? 'Enter your account details to continue.'
              : 'Fill in your details to create your account.'}
          </p>

          <Alert message={error} />

          <form onSubmit={submit}>
            {mode === 'register' && (
              <div className="form-grid">
                <label>
                  First name
                  <input
                    name="firstName"
                    value={form.firstName}
                    onChange={update}
                    required
                  />
                </label>
                <label>
                  Last name
                  <input
                    name="lastName"
                    value={form.lastName}
                    onChange={update}
                    required
                  />
                </label>
              </div>
            )}

            <label>
              Email address or username
              <input
                name="email"
                value={form.email}
                onChange={update}
                placeholder="Enter your email or username"
                required
              />
            </label>

            <label>
              Password
              <input
                name="password"
                type="password"
                value={form.password}
                onChange={update}
                placeholder="Enter your password"
                minLength={8}
                required
              />
            </label>

            <button className="primary-btn" type="submit" disabled={loading}>
              {loading
                ? 'Please wait...'
                : mode === 'login'
                  ? 'Sign in to account'
                  : 'Create account'}
              <span>→</span>
            </button>
          </form>

          <div className="switch-auth">
            {mode === 'login'
              ? "Don't have an account? "
              : 'Already registered? '}
            <button onClick={() => {
              setMode(mode === 'login' ? 'register' : 'login');
              setError('');
            }}>
              {mode === 'login' ? 'Create account' : 'Sign in'}
            </button>
          </div>

          <div className="secure-note">
            <span>◆</span> Secure account access <i>•</i> Protected connection
          </div>
        </div>

        <div className="auth-bottom">
          <span>© {new Date().getFullYear()} NexaVest</span>
          <span>Secure account access</span>
        </div>
      </section>
    </div>
  );
}

function AppShell({ user, active, setActive, logout, children }) {
  const adminMenu = [
    ['overview', '▦', 'Overview'],
    ['news', '▤', 'News & Updates'],
    ['users', '♙', 'Customers'],
    ['plans', '◈', 'Investment plans'],
    ['investments', '◆', 'Manage investments'],
    ['trades', '↗', 'Trade records'],
    ['portfolio', '◉', 'Portfolio reports'],
    ['wallet-credit', '＋', 'Credit wallet'],
    ['payment-methods', '₿', 'Payment addresses'],
    ['deposits', '↓', 'Deposits'],
    ['withdrawals', '↑', 'Withdrawals'],
    ['audit', '☷', 'Audit trail']
  ];

  const customerMenu = [
    ['overview', '▦', 'Overview'],
    ['news', '▤', 'News & Updates'],
    ['plans', '◈', 'Investment plans'],
    ['investments', '◆', 'My investments'],
    ['wallet', '◉', 'My wallet'],
    ['deposit', '↓', 'Make a deposit'],
    ['withdraw', '↑', 'Withdraw funds'],
    ['transactions', '☷', 'Transactions'],
    ['profile', '♙', 'My profile']
  ];

  const menu = user.role === 'admin' ? adminMenu : customerMenu;

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <Brand />
        <div className="workspace-label">
          {user.role === 'admin' ? 'ADMINISTRATION' : 'MY WORKSPACE'}
        </div>

        <nav>
          {menu.map(([key, icon, label]) => (
            <button
              key={key}
              className={active === key ? 'selected' : ''}
              onClick={() => setActive(key)}
            >
              <span>{icon}</span>{label}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="help-card">
            <b>Need assistance?</b>
            <span>
              Contact the NexaVest support team if you need help with your account.
            </span>
          </div>

          <div className="user-mini">
            <div className="avatar">
              {(user.firstName || user.username || 'N').charAt(0).toUpperCase()}
            </div>
            <div className="user-mini-text">
              <b>
                {user.firstName
                  ? `${user.firstName} ${user.lastName || ''}`
                  : user.username}
              </b>
              <span>
                {user.role === 'admin' ? 'Administrator' : 'Customer account'}
              </span>
            </div>
            <button
              className="logout-button"
              title="Sign out"
              onClick={logout}
            >
              <span>↪</span>
              <span>Logout</span>
            </button>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="crumb">
            NexaVest <span className="crumb-sep">/</span>
            <b>{active.replace('-', ' ')}</b>
          </div>
          <div className="top-actions">
            <span className="status-dot" /> Account active
            <div className="top-avatar">
              {(user.firstName || user.username || 'N').charAt(0).toUpperCase()}
            </div>
          </div>
        </header>
        <div className="page-content">{children}</div>
      </main>
    </div>
  );
}

function Heading({ eyebrow, title, description, action }) {
  return (
    <div className="page-heading">
      <div>
        <div className="eyebrow green">{eyebrow || 'NEXAVEST'}</div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action && <div>{action}</div>}
    </div>
  );
}

function Panel({ title, description, children, extra }) {
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h3>{title}</h3>
          {description && <p>{description}</p>}
        </div>
        {extra}
      </div>
      {children}
    </section>
  );
}

function AdminNewsPanel() {
  const [items, setItems] = useState([]);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [image, setImage] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [statusNotification, setStatusNotification] = useState('');
  const previousRequestStatuses = useRef(null);
  async function loadNews() {
    const data = await request('/admin/news');
    setItems(data.news || []);
  }
  useEffect(() => {
    loadNews().catch(err => setError(err.message));
  }, []);
  async function submitNews(e) {
    e.preventDefault();
    const formElement = e.currentTarget;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const form = new FormData();
      form.append('title', title);
      form.append('content', content);
      if (image) form.append('image', image);
      const token = sessionStorage.getItem('nexavest_token');
      const response = await fetch(`${API}/admin/news`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: form
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || 'Could not create news.');
      setTitle('');
      setContent('');
      setImage(null);
      formElement.reset();
      setNotice('News saved successfully. Publish it when you are ready.');
      await loadNews();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function togglePublish(item) {
    setError('');
    setNotice('');
    try {
      await request(`/admin/news/${item.id}/publish`, {
        method: 'PATCH',
        body: JSON.stringify({ published: !item.published })
      });
      setNotice(item.published ? 'News unpublished.' : 'News published successfully.');
      await loadNews();
    } catch (err) {
      setError(err.message);
    }
  }
  async function deleteNews(id) {
    if (!window.confirm('Are you sure you want to delete this news post?')) return;
    setError('');
    setNotice('');
    try {
      await request(`/admin/news/${id}`, { method: 'DELETE' });
      setNotice('News deleted.');
      await loadNews();
    } catch (err) {
      setError(err.message);
    }
  }
  const origin = API.replace(/\/api$/, '');
  return (
    <div>
      <div className="page-heading">
        <div>
          <div className="eyebrow">PLATFORM COMMUNICATION</div>
          <h2>News & Updates</h2>
          <p>Publish announcements and updates for NexaVest customers.</p>
        </div>
      </div>
      {error && <div className="alert error">{error}</div>}
      {notice && <div className="alert success">{notice}</div>}
      <div className="panel" style={{ padding: 24, marginBottom: 24 }}>
        <h3 style={{ marginTop: 0 }}>Create a news post</h3>
        <form onSubmit={submitNews}>
          <label style={{ display: 'block', marginBottom: 8 }}>Headline</label>
          <input
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="Enter news headline"
            required
            maxLength={180}
            style={{ width: '100%', padding: 13, marginBottom: 18, boxSizing: 'border-box' }}
          />
          <label style={{ display: 'block', marginBottom: 8 }}>News content</label>
          <textarea
            value={content}
            onChange={e => setContent(e.target.value)}
            placeholder="Write your announcement or update here..."
            required
            rows={7}
            style={{ width: '100%', padding: 13, marginBottom: 18, boxSizing: 'border-box', resize: 'vertical' }}
          />
          <label style={{ display: 'block', marginBottom: 8 }}>Upload an image (optional, maximum 5MB)</label>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={e => setImage(e.target.files[0] || null)}
            style={{ display: 'block', marginBottom: 20 }}
          />
          <button type="submit" className="primary-btn" disabled={busy}>
            {busy ? 'Saving...' : 'Save News Post'}
          </button>
        </form>
      </div>
      <div className="panel" style={{ padding: 24 }}>
        <h3 style={{ marginTop: 0 }}>Manage news posts ({items.length})</h3>
        {items.length === 0 ? (
          <p>No news posts yet. Create your first announcement above.</p>
        ) : items.map(item => (
          <div key={item.id} style={{ borderTop: '1px solid #e5e7eb', padding: '20px 0' }}>
            {item.image_url && (
              <img
                src={item.image_url.startsWith("http") ? item.image_url : `http://localhost:5000/${item.image_url.replace(/^\/+/, "")}` }
                alt={item.title}
                style={{ width: '100%', maxWidth: 420, maxHeight: 220, objectFit: 'cover', borderRadius: 10, display: 'block', marginBottom: 12 }}
              />
            )}
            <h3>{item.title}</h3>
            <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.7 }}>{item.content}</p>
            <small>{item.created_at}</small>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 14 }}>
              <button type="button" onClick={() => togglePublish(item)} className="primary-btn">
                {item.published ? 'Unpublish' : 'Publish'}
              </button>
              <button type="button" onClick={() => deleteNews(item.id)} className="table-action">
                Delete
              </button>
              <span style={{ alignSelf: 'center', fontWeight: 600 }}>
                {item.published ? 'Published' : 'Draft'}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
function CustomerNewsPanel() {
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const origin = API.replace(/\/api$/, '');
  useEffect(() => {
    request('/news')
      .then(data => setItems(data.news || []))
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, []);
  return (
    <div>
      <div className="page-heading">
        <div>
          <div className="eyebrow">LATEST FROM NEXAVEST</div>
          <h2>News & Updates</h2>
          <p>Stay informed about announcements and platform updates.</p>
        </div>
      </div>
      {error && <div className="alert error">{error}</div>}
      {loading ? (
        <div className="panel" style={{ padding: 25 }}>Loading news...</div>
      ) : items.length === 0 ? (
        <div className="panel" style={{ padding: 25 }}>
          <h3>No announcements yet</h3>
          <p>New updates from NexaVest will appear here.</p>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 22 }}>
          {items.map(item => (
            <article key={item.id} className="panel" style={{ padding: 22 }}>
              {item.image_url && (
                <img
                  src={item.image_url.startsWith("http") ? item.image_url : `http://localhost:5000/${item.image_url.replace(/^\/+/, "")}` }
                  alt={item.title}
                  style={{ width: '100%', maxHeight: 340, objectFit: 'cover', borderRadius: 12, marginBottom: 16 }}
                />
              )}
              <div className="eyebrow green">NEXAVEST UPDATE</div>
              <h2 style={{ margin: '10px 0' }}>{item.title}</h2>
              <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.8 }}>{item.content}</p>
              <small style={{ color: '#888' }}>
                {item.created_at ? new Date(item.created_at.replace(' ', 'T') + (item.created_at.includes('Z') ? '' : 'Z')).toLocaleString() : ''}
              </small>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}function AdminPanel({ active }) {
  const [summary, setSummary] = useState({});
  const [users, setUsers] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [plans, setPlans] = useState([]);
  const [audit, setAudit] = useState([]);
  const [methods, setMethods] = useState([]);
  const [deposits, setDeposits] = useState([]);
  const [withdrawals, setWithdrawals] = useState([]);

  const [adminInvestments, setAdminInvestments] = useState([]);
  const [adminTrades, setAdminTrades] = useState([]);
  const [portfolioSummary, setPortfolioSummary] = useState({});

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [statusNotification, setStatusNotification] = useState('');
  const previousRequestStatuses = useRef(null);

  const [methodForm, setMethodForm] = useState({
    asset: 'USDT',
    network: 'TRC20',
    wallet_address: '',
    instructions: ''
  });

  const [planForm, setPlanForm] = useState({
    name: '',
    category: '',
    description: '',
    minimum_amount: '',
    duration: ''
  });

  const [investmentForm, setInvestmentForm] = useState({
    user_id: '',
    plan_id: '',
    name: '',
    amount: '',
    asset: 'USD',
    current_value: '',
    status: 'active',
    start_date: '',
    maturity_date: '',
    admin_note: ''
  });

  const [tradeForm, setTradeForm] = useState({
    user_id: '',
    investment_id: '',
    symbol: '',
    side: 'buy',
    quantity: '',
    entry_price: '',
    fees: '0',
    admin_note: ''
  });

  const [creditForm, setCreditForm] = useState({
    user_id: '',
    asset: 'USD',
    amount: '',
    reason: ''
  });

  const customers = users.filter(u => u.role !== 'admin');

  async function loadData(isBackground = false) {
    if (!isBackground) {
      setLoading(true);
      setError('');
    }
    const errors = [];

    try {
      const data = await request('/admin/users');
      setUsers(
        Array.isArray(data.users)
          ? data.users
          : Array.isArray(data.data)
            ? data.data
            : []
      );
    } catch (err) {
      setUsers([]);
      errors.push(`Customer accounts: ${err.message}`);
    }

    const sections = [
      {
        name: 'Overview',
        path: '/admin/summary',
        update: d => setSummary(d.stats || d.summary || d || {})
      },
      {
        name: 'Investment plans',
        path: '/admin/plans',
        update: d => setPlans(d.plans || [])
      },
      {
        name: 'Audit trail',
        path: '/admin/audit',
        update: d => setAudit(d.audit || d.logs || [])
      },
      {
        name: 'Payment addresses',
        path: '/admin/payment-methods',
        update: d => setMethods(d.paymentMethods || [])
      },
      {
        name: 'Deposits',
        path: '/admin/deposits',
        update: d => setDeposits(d.deposits || [])
      },
      {
        name: 'Withdrawals',
        path: '/admin/withdrawals',
        update: d => setWithdrawals(d.withdrawals || [])
      },
      {
        name: 'Investment records',
        path: '/admin/investments',
        update: d => setAdminInvestments(d.investments || [])
      },
      {
        name: 'Trade records',
        path: '/admin/trades',
        update: d => setAdminTrades(d.trades || [])
      },
      {
        name: 'Portfolio report',
        path: '/admin/portfolio-summary',
        update: d => setPortfolioSummary(d || {})
      }
    ];

    await Promise.all(sections.map(async section => {
      try {
        section.update(await request(section.path));
      } catch (err) {
        errors.push(`${section.name}: ${err.message}`);
      }
    }));

    if (errors.length) {
      setError(
        `Some admin information could not be loaded. ${errors.join(' | ')}`
      );
    }

    setLoading(false);
  }

  useEffect(() => {
    loadData();
  }, []);

  async function changeUserStatus(id, status) {
    setError('');
    setNotice('');

    try {
      await request(`/admin/users/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status })
      });
      setNotice('Customer account updated.');
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function togglePlan(plan) {
    setError('');
    setNotice('');

    const status = plan.status === 'active' ? 'inactive' : 'active';

    try {
      await request(`/admin/plans/${plan.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status })
      });
      setNotice(`Plan ${status === 'active' ? 'activated' : 'deactivated'} successfully.`);
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function createPlan(event) {
    event.preventDefault();
    setError('');
    setNotice('');

    const amount = Number(planForm.minimum_amount);

    if (!planForm.name.trim() || !planForm.category.trim() ||
        !planForm.description.trim()) {
      setError('Complete all required plan fields.');
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter a valid minimum amount.');
      return;
    }

    try {
      await request('/admin/plans', {
        method: 'POST',
        body: JSON.stringify({
          name: planForm.name.trim(),
          category: planForm.category.trim(),
          description: planForm.description.trim(),
          minimum_amount: amount,
          term: planForm.duration.trim() || 'To be confirmed',
          risk_level: 'Not rated'
        })
      });

      setPlanForm({
        name: '',
        category: '',
        description: '',
        minimum_amount: '',
        duration: ''
      });

      setNotice('Investment plan created successfully.');
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function savePaymentMethod(event) {
    event.preventDefault();
    setError('');
    setNotice('');

    try {
      await request('/admin/payment-methods', {
        method: 'POST',
        body: JSON.stringify(methodForm)
      });

      setMethodForm({
        asset: 'USDT',
        network: 'TRC20',
        wallet_address: '',
        instructions: ''
      });

      setNotice('Payment address added successfully.');
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function togglePaymentMethod(method) {
    setError('');
    setNotice('');

    try {
      await request(`/admin/payment-methods/${method.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          asset: method.asset,
          network: method.network,
          wallet_address: method.wallet_address,
          instructions: method.instructions || '',
          status: method.status === 'active' ? 'inactive' : 'active'
        })
      });

      setNotice('Payment address status updated.');
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function reviewDeposit(id, status) {
    const note = window.prompt(
      status === 'approved'
        ? 'Add an approval note (optional):'
        : 'Enter the reason for rejection:'
    );

    if (note === null) return;

    try {
      await request(`/admin/deposits/${id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ status, admin_note: note })
      });

      setNotice(`Deposit ${status}.`);
      setError('');
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function reviewWithdrawal(id, status) {
    const message = status === 'completed'
      ? 'Confirm that you have sent the cryptocurrency to the customer. Add a note:'
      : status === 'approved'
        ? 'Add an approval note (optional):'
        : 'Enter the reason for rejection:';

    const note = window.prompt(message);
    if (note === null) return;

    try {
      await request(`/admin/withdrawals/${id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ status, admin_note: note })
      });

      setNotice(`Withdrawal marked ${status}.`);
      setError('');
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function createInvestment(event) {
    event.preventDefault();
    setError('');
    setNotice('');

    const amount = Number(investmentForm.amount);
    const currentValue = investmentForm.current_value === ''
      ? amount
      : Number(investmentForm.current_value);

    if (!investmentForm.user_id) {
      setError('Select a customer.');
      return;
    }

    if (!investmentForm.name.trim()) {
      setError('Enter the investment name.');
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter a valid investment amount.');
      return;
    }

    if (!Number.isFinite(currentValue) || currentValue < 0) {
      setError('Enter a valid current value.');
      return;
    }

    try {
      await request('/admin/investments', {
        method: 'POST',
        body: JSON.stringify({
          user_id: Number(investmentForm.user_id),
          plan_id: investmentForm.plan_id
            ? Number(investmentForm.plan_id)
            : null,
          name: investmentForm.name.trim(),
          amount,
          asset: investmentForm.asset.toUpperCase(),
          current_value: currentValue,
          status: investmentForm.status,
          start_date: investmentForm.start_date || null,
          maturity_date: investmentForm.maturity_date || null,
          admin_note: investmentForm.admin_note.trim()
        })
      });

      setInvestmentForm({
        user_id: '',
        plan_id: '',
        name: '',
        amount: '',
        asset: 'USD',
        current_value: '',
        status: 'active',
        start_date: '',
        maturity_date: '',
        admin_note: ''
      });

      setNotice('Investment record created successfully.');
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function editInvestment(item) {
    const value = window.prompt(
      `Enter the new recorded current value for ${item.name}:`,
      String(item.current_value ?? item.amount ?? 0)
    );

    if (value === null) return;

    const currentValue = Number(value);
    if (!Number.isFinite(currentValue) || currentValue < 0) {
      setError('Enter a valid current value.');
      return;
    }

    const status = window.prompt(
      'Enter status: pending, active, completed or cancelled',
      item.status || 'active'
    );

    if (status === null) return;

    const allowed = ['pending', 'active', 'completed', 'cancelled'];
    if (!allowed.includes(status.toLowerCase())) {
      setError('Invalid investment status.');
      return;
    }

    const adminNote = window.prompt(
      'Enter an admin note (leave blank if none):',
      item.admin_note || ''
    );

    if (adminNote === null) return;

    try {
      await request(`/admin/investments/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          current_value: currentValue,
          status: status.toLowerCase(),
          admin_note: adminNote
        })
      });

      setNotice('Investment record updated.');
      setError('');
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function createTrade(event) {
    event.preventDefault();
    setError('');
    setNotice('');

    const quantity = Number(tradeForm.quantity);
    const entryPrice = Number(tradeForm.entry_price);
    const fees = Number(tradeForm.fees || 0);

    if (!tradeForm.user_id) {
      setError('Select a customer for this trade.');
      return;
    }

    if (!tradeForm.symbol.trim()) {
      setError('Enter the trade symbol.');
      return;
    }

    if (!Number.isFinite(quantity) || quantity <= 0 ||
        !Number.isFinite(entryPrice) || entryPrice <= 0 ||
        !Number.isFinite(fees) || fees < 0) {
      setError('Enter valid quantity, entry price and fees.');
      return;
    }

    try {
      await request('/admin/trades', {
        method: 'POST',
        body: JSON.stringify({
          user_id: Number(tradeForm.user_id),
          investment_id: tradeForm.investment_id
            ? Number(tradeForm.investment_id)
            : null,
          symbol: tradeForm.symbol.trim().toUpperCase(),
          side: tradeForm.side,
          quantity,
          entry_price: entryPrice,
          fees,
          admin_note: tradeForm.admin_note.trim()
        })
      });

      setTradeForm({
        user_id: '',
        investment_id: '',
        symbol: '',
        side: 'buy',
        quantity: '',
        entry_price: '',
        fees: '0',
        admin_note: ''
      });

      setNotice('Trade record created successfully.');
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function closeTrade(item) {
    const exitValue = window.prompt(
      `Enter the exit price for ${item.symbol}:`,
      ''
    );

    if (exitValue === null) return;

    const exitPrice = Number(exitValue);
    if (!Number.isFinite(exitPrice) || exitPrice <= 0) {
      setError('Enter a valid exit price.');
      return;
    }

    const feeValue = window.prompt(
      'Enter the final total fees for this trade:',
      String(item.fees || 0)
    );

    if (feeValue === null) return;

    const fees = Number(feeValue);
    if (!Number.isFinite(fees) || fees < 0) {
      setError('Enter valid fees.');
      return;
    }

    const note = window.prompt('Admin note (optional):', item.admin_note || '');
    if (note === null) return;

    try {
      await request(`/admin/trades/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: 'closed',
          exit_price: exitPrice,
          fees,
          admin_note: note
        })
      });

      setNotice('Trade closed and recorded successfully.');
      setError('');
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function cancelTrade(item) {
    if (!window.confirm(`Cancel trade ${item.symbol}?`)) return;

    try {
      await request(`/admin/trades/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: 'cancelled',
          exit_price: item.exit_price || null,
          fees: Number(item.fees || 0),
          admin_note: item.admin_note || ''
        })
      });

      setNotice('Trade cancelled.');
      setError('');
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function creditWallet(event) {
    event.preventDefault();
    setError('');
    setNotice('');

    const amount = Number(creditForm.amount);

    if (!creditForm.user_id) {
      setError('Select a customer.');
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter a valid amount greater than zero.');
      return;
    }

    if (!creditForm.reason.trim()) {
      setError('Enter a reason for this wallet credit.');
      return;
    }

    const reference =
      `NV-ADMIN-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    try {
      const result = await request(
        `/admin/users/${creditForm.user_id}/credit`,
        {
          method: 'POST',
          body: JSON.stringify({
            amount,
            asset: creditForm.asset.toUpperCase(),
            reason: creditForm.reason.trim(),
            reference
          })
        }
      );

      setCreditForm({
        user_id: '',
        asset: 'USD',
        amount: '',
        reason: ''
      });

      setNotice(
        `${result.message || 'Wallet credited successfully.'} Reference: ${reference}`
      );

      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) {
    return (
      <div className="loading-screen">
        <Brand small />
        <p>Loading administration...</p>
      </div>
    );
  }

  const investmentStats = portfolioSummary.investments || [];
  const tradeStats = portfolioSummary.trades || {};

  return (
    <>
      <Alert message={error} />
      <Alert message={notice} success />
      {statusNotification && (
        <div className='success-alert' style={{
          marginBottom: 18,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12
        }}>
          <span><b>Account update:</b> {statusNotification}</span>
          <button className='table-action' onClick={() => setStatusNotification('')}>Dismiss</button>
        </div>
      )}

      {active === 'overview' && <>
        <Heading
          eyebrow="ADMINISTRATOR WORKSPACE"
          title="Platform overview"
          description="Monitor customers, payment requests and platform activity."
          action={
            <button className="table-action" onClick={loadData}>
              Refresh data ↻
            </button>
          }
        />

        <div className="stat-grid">
          <Stat
            label="Total customers"
            value={summary.totalUsers ?? summary.total_users ?? summary.customers ?? users.length}
            icon="♙"
          />
          <Stat
            label="Active plans"
            value={summary.activePlans ?? summary.active_plans ?? plans.filter(p => p.status === 'active').length}
            icon="◈"
          />
          <Stat
            label="Pending deposits"
            value={summary.pendingDeposits ?? summary.pending_deposits ?? deposits.filter(d => d.status === 'pending').length}
            icon="↓"
          />
          <Stat
            label="Pending withdrawals"
            value={summary.pendingWithdrawals ?? summary.pending_withdrawals ?? withdrawals.filter(w => w.status === 'pending').length}
            icon="↑"
          />
        </div>

        <div className="content-grid">
          <Panel title="Recent deposit requests">
            {deposits.length === 0 ? <Empty /> : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>Customer</th><th>Amount</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {deposits.slice(0, 5).map(item => (
                      <tr key={item.id}>
                        <td>{item.username || item.email || `User ${item.user_id}`}</td>
                        <td>{money(item.amount, item.asset)}</td>
                        <td><Status value={item.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <Panel title="Recent withdrawals">
            {withdrawals.length === 0 ? <Empty /> : (
              <div className="quick-list">
                {withdrawals.slice(0, 5).map(item => (
                  <div className="plan-admin-item" key={item.id}>
                    <div>
                      <b>{item.username || item.email || `User ${item.user_id}`}</b>
                      <small>{money(item.amount, item.asset)}</small>
                    </div>
                    <Status value={item.status} />
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      </>}

      {active === 'users' && <>
        <Heading
          title="Customer management"
          description="View and manage registered customer accounts."
        />

        <Panel
          title={`Registered accounts (${users.length})`}
          description="Customer accounts returned by the NexaVest database."
          extra={<button className="table-action" onClick={loadData}>Refresh accounts ↻</button>}
        >
          <div style={{ marginBottom: 16, maxWidth: 420 }}>
            <input
              type="search"
              value={userSearch}
              onChange={e => setUserSearch(e.target.value)}
              placeholder="Search name, username or email"
              style={{
                width: '100%',
                height: 42,
                border: '1px solid #dce4ea',
                borderRadius: 8,
                padding: '0 13px'
              }}
            />
          </div>

          {users.length === 0 ? <Empty title="No registered accounts were returned" /> : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Customer</th><th>Username</th><th>Email</th>
                    <th>Role</th><th>Registered</th><th>Status</th><th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {users.filter(item => [
                    item.first_name, item.firstName, item.last_name,
                    item.lastName, item.username, item.email, item.role, item.status
                  ].some(v => String(v || '').toLowerCase().includes(userSearch.trim().toLowerCase())))
                    .map(item => {
                      const fullName =
                        `${item.first_name || item.firstName || ''} ${item.last_name || item.lastName || ''}`.trim()
                        || item.username || 'Customer';

                      return (
                        <tr key={item.id}>
                          <td>
                            <b>{fullName}</b>
                            <small className="sub-cell">Account ID: {item.id}</small>
                          </td>
                          <td>{item.username || '—'}</td>
                          <td>{item.email || '—'}</td>
                          <td>{item.role || 'customer'}</td>
                          <td>{date(item.created_at || item.createdAt)}</td>
                          <td><Status value={item.status} /></td>
                          <td>
                            {item.role !== 'admin' && (
                              <button
                                className="table-action"
                                onClick={() => changeUserStatus(
                                  item.id,
                                  item.status === 'active' ? 'suspended' : 'active'
                                )}
                              >
                                {item.status === 'active' ? 'Suspend' : 'Activate'}
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </>}

      {active === 'plans' && <>
        <Heading
          title="Investment plans"
          description="Create and manage the plans displayed to customers."
        />

        <div className="plans-admin-grid">
          <Panel title="Create a plan" description="Enter all required plan information">
            <form className="admin-form" onSubmit={createPlan}>
              <label>Plan name
                <input value={planForm.name} onChange={e => setPlanForm({ ...planForm, name: e.target.value })} required />
              </label>
              <label>Category
                <select value={planForm.category} onChange={e => setPlanForm({ ...planForm, category: e.target.value })} required>
                  <option value="">Select a category</option>
                  {['Fixed Income', 'Global Markets', 'Core Wealth', 'Real Estate', 'Digital Assets', 'Commodities', 'Other'].map(v => <option key={v}>{v}</option>)}
                </select>
              </label>
              <label>Description
                <textarea value={planForm.description} onChange={e => setPlanForm({ ...planForm, description: e.target.value })} required />
              </label>
              <label>Minimum amount (asset units)
                <input type="number" min="0.00000001" step="any" value={planForm.minimum_amount} onChange={e => setPlanForm({ ...planForm, minimum_amount: e.target.value })} required />
              </label>
              <label>Duration / Term
                <input value={planForm.duration} onChange={e => setPlanForm({ ...planForm, duration: e.target.value })} placeholder="e.g. 30 days or To be confirmed" />
              </label>
              <div className="alert">
                Only enter company-approved investment terms. Do not advertise unverified returns.
              </div>
              <button className="primary-btn">Create plan <span>+</span></button>
            </form>
          </Panel>

          <Panel title="Existing plans" description="Activate or deactivate plans available to customers" extra={<button className="table-action" onClick={loadData}>Refresh ↻</button>}>
            {plans.length === 0 ? <Empty title="No plans created yet" /> : (
              <div className="plan-admin-list">
                {plans.map(plan => (
                  <div className="plan-admin-item" key={plan.id}>
                    <div>
                      <b>{plan.name}</b>
                      <small>{plan.category || 'Uncategorised'}</small>
                      <small>Minimum: {plan.minimum_amount} asset units</small>
                      <small>Term: {plan.term || 'To be confirmed'}</small>
                      <Status value={plan.status} />
                    </div>
                    <button className="table-action" onClick={() => togglePlan(plan)}>
                      {plan.status === 'active' ? 'Deactivate' : 'Activate'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      </>}

      {active === 'investments' && <>
        <Heading
          title="Manage investments"
          description="Create and update investment records for customers."
          action={<button className="table-action" onClick={loadData}>Refresh ↻</button>}
        />

        <Panel title="Create customer investment" description="This creates an investment record. It does not deduct money from the customer's wallet.">
          <form className="admin-form" onSubmit={createInvestment}>
            <div className="form-grid">
              <label>Customer
                <select value={investmentForm.user_id} onChange={e => setInvestmentForm({ ...investmentForm, user_id: e.target.value })} required>
                  <option value="">Select customer</option>
                  {customers.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.first_name || c.firstName || c.username || c.email} — ID {c.id}
                    </option>
                  ))}
                </select>
              </label>

              <label>Related plan (optional)
                <select value={investmentForm.plan_id} onChange={e => setInvestmentForm({ ...investmentForm, plan_id: e.target.value })}>
                  <option value="">No linked plan</option>
                  {plans.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>

              <label>Investment name
                <input value={investmentForm.name} onChange={e => setInvestmentForm({ ...investmentForm, name: e.target.value })} placeholder="Enter investment name" required />
              </label>

              <label>Asset
                <input value={investmentForm.asset} onChange={e => setInvestmentForm({ ...investmentForm, asset: e.target.value.toUpperCase() })} required />
              </label>

              <label>Amount invested
                <input type="number" min="0.00000001" step="any" value={investmentForm.amount} onChange={e => setInvestmentForm({ ...investmentForm, amount: e.target.value })} required />
              </label>

              <label>Recorded current value
                <input type="number" min="0" step="any" value={investmentForm.current_value} onChange={e => setInvestmentForm({ ...investmentForm, current_value: e.target.value })} placeholder="Leave blank to use amount invested" />
              </label>

              <label>Status
                <select value={investmentForm.status} onChange={e => setInvestmentForm({ ...investmentForm, status: e.target.value })}>
                  <option value="pending">Pending</option>
                  <option value="active">Active</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </label>

              <label>Start date
                <input type="date" value={investmentForm.start_date} onChange={e => setInvestmentForm({ ...investmentForm, start_date: e.target.value })} />
              </label>

              <label>Maturity date
                <input type="date" value={investmentForm.maturity_date} onChange={e => setInvestmentForm({ ...investmentForm, maturity_date: e.target.value })} />
              </label>
            </div>

            <label>Admin note
              <textarea value={investmentForm.admin_note} onChange={e => setInvestmentForm({ ...investmentForm, admin_note: e.target.value })} />
            </label>

            <button className="primary-btn" disabled={!customers.length}>
              Create investment record <span>+</span>
            </button>
            {!customers.length && <p className="muted">No customer accounts are available.</p>}
          </form>
        </Panel>

        <Panel title={`All investment records (${adminInvestments.length})`} description="Update the recorded value and status when you have verified information.">
          {adminInvestments.length === 0 ? <Empty title="No investment records found" /> : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Customer</th><th>Investment</th><th>Asset</th>
                    <th>Amount</th><th>Current value</th><th>Status</th>
                    <th>Start date</th><th>Maturity</th><th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {adminInvestments.map(item => (
                    <tr key={item.id}>
                      <td>
                        <b>{item.username || item.email || `User ${item.user_id}`}</b>
                        <small className="sub-cell">ID: {item.user_id}</small>
                      </td>
                      <td>
                        <b>{item.name || item.plan_name || 'Investment'}</b>
                        <small className="sub-cell">Record #{item.id}</small>
                      </td>
                      <td>{item.asset}</td>
                      <td>{money(item.amount, item.asset)}</td>
                      <td>{money(item.current_value ?? item.amount, item.asset)}</td>
                      <td><Status value={item.status} /></td>
                      <td>{date(item.start_date)}</td>
                      <td>{date(item.maturity_date)}</td>
                      <td><button className="table-action" onClick={() => editInvestment(item)}>Edit</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </>}

      {active === 'trades' && <>
        <Heading
          title="Trade records"
          description="Record trade activity and update open trades when an exit price is available."
          action={<button className="table-action" onClick={loadData}>Refresh ↻</button>}
        />

        <div className="alert">
          These are administrative trade records only. Creating a record does not place an order with a broker or execute a live market trade. Record only verified trade information.
        </div>

        <Panel title="Record a trade">
          <form className="admin-form" onSubmit={createTrade}>
            <div className="form-grid">
              <label>Customer
                <select value={tradeForm.user_id} onChange={e => setTradeForm({ ...tradeForm, user_id: e.target.value })} required>
                  <option value="">Select customer</option>
                  {customers.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.first_name || c.firstName || c.username || c.email} — ID {c.id}
                    </option>
                  ))}
                </select>
              </label>

              <label>Related investment (optional)
                <select value={tradeForm.investment_id} onChange={e => setTradeForm({ ...tradeForm, investment_id: e.target.value })}>
                  <option value="">No linked investment</option>
                  {adminInvestments.map(i => (
                    <option key={i.id} value={i.id}>
                      #{i.id} — {i.name} ({i.asset})
                    </option>
                  ))}
                </select>
              </label>

              <label>Symbol / Asset
                <input value={tradeForm.symbol} onChange={e => setTradeForm({ ...tradeForm, symbol: e.target.value.toUpperCase() })} placeholder="e.g. BTCUSDT" required />
              </label>

              <label>Trade side
                <select value={tradeForm.side} onChange={e => setTradeForm({ ...tradeForm, side: e.target.value })}>
                  <option value="buy">Buy</option>
                  <option value="sell">Sell</option>
                </select>
              </label>

              <label>Quantity
                <input type="number" min="0.00000001" step="any" value={tradeForm.quantity} onChange={e => setTradeForm({ ...tradeForm, quantity: e.target.value })} required />
              </label>

              <label>Entry price
                <input type="number" min="0.00000001" step="any" value={tradeForm.entry_price} onChange={e => setTradeForm({ ...tradeForm, entry_price: e.target.value })} required />
              </label>

              <label>Fees
                <input type="number" min="0" step="any" value={tradeForm.fees} onChange={e => setTradeForm({ ...tradeForm, fees: e.target.value })} />
              </label>
            </div>

            <label>Admin note
              <textarea value={tradeForm.admin_note} onChange={e => setTradeForm({ ...tradeForm, admin_note: e.target.value })} />
            </label>

            <button className="primary-btn" disabled={!customers.length}>
              Save trade record <span>+</span>
            </button>
          </form>
        </Panel>

        <Panel title={`Trade history (${adminTrades.length})`}>
          {adminTrades.length === 0 ? <Empty title="No trade records found" /> : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Customer</th><th>Symbol</th><th>Side</th>
                    <th>Quantity</th><th>Entry price</th><th>Exit price</th>
                    <th>Fees</th><th>Profit / Loss</th><th>Status</th><th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {adminTrades.map(item => (
                    <tr key={item.id}>
                      <td>{item.username || item.email || `User ${item.user_id}`}</td>
                      <td><b>{item.symbol}</b></td>
                      <td>{item.side}</td>
                      <td>{item.quantity}</td>
                      <td>{money(item.entry_price, item.asset || 'USD')}</td>
                      <td>{item.exit_price == null ? '—' : money(item.exit_price, item.asset || 'USD')}</td>
                      <td>{money(item.fees, item.asset || 'USD')}</td>
                      <td>{item.profit_loss == null ? '—' : money(item.profit_loss, item.asset || 'USD')}</td>
                      <td><Status value={item.status} /></td>
                      <td>
                        {item.status === 'open' && <>
                          <button className="table-action" onClick={() => closeTrade(item)}>Close</button>
                          {' '}
                          <button className="table-action" onClick={() => cancelTrade(item)}>Cancel</button>
                        </>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </>}

      {active === 'portfolio' && <>
        <Heading
          title="Portfolio reports"
          description="Review investment and trade information. Different assets are reported separately."
          action={<button className="table-action" onClick={loadData}>Refresh reports ↻</button>}
        />

        <div className="alert">
          Portfolio figures are based on records stored in NexaVest. Trade profit and loss is shown only where a trade has a recorded exit price and calculated result.
        </div>

        <Panel title="Investment summary by asset">
          {investmentStats.length === 0 ? <Empty title="No investment summary available" /> : (
            <div className="customer-plan-grid">
              {investmentStats.map((item, index) => (
                <div className="customer-plan" key={`${item.asset}-${index}`}>
                  <span className="eyebrow green">{item.asset || 'ASSET'}</span>
                  <h3>{money(item.total_invested ?? item.totalInvested ?? 0, item.asset)}</h3>
                  <p>Total amount invested</p>
                  <div className="plan-meta">
                    <div>
                      <small>Recorded current value</small>
                      <b>{money(item.current_value ?? item.currentValue ?? 0, item.asset)}</b>
                    </div>
                  </div>
                  <div className="plan-footer">
                    <span>Investment records</span>
                    <b>{item.count ?? item.total ?? 0}</b>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <div className="stat-grid">
          <Stat
            label="Total trade records"
            value={tradeStats.total ?? tradeStats.total_trades ?? adminTrades.length}
            icon="↗"
          />
          <Stat
            label="Open trades"
            value={tradeStats.open ?? tradeStats.open_trades ?? adminTrades.filter(t => t.status === 'open').length}
            icon="◷"
          />
          <Stat
            label="Closed trades"
            value={tradeStats.closed ?? tradeStats.closed_trades ?? adminTrades.filter(t => t.status === 'closed').length}
            icon="✓"
          />
          <Stat
            label="Cancelled trades"
            value={tradeStats.cancelled ?? tradeStats.cancelled_trades ?? adminTrades.filter(t => t.status === 'cancelled').length}
            icon="×"
          />
        </div>

        <Panel title="Trade records">
          {adminTrades.length === 0 ? <Empty /> : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Customer</th><th>Symbol</th><th>Side</th><th>Quantity</th><th>Status</th><th>Profit / Loss</th></tr>
                </thead>
                <tbody>
                  {adminTrades.map(item => (
                    <tr key={item.id}>
                      <td>{item.username || item.email || `User ${item.user_id}`}</td>
                      <td>{item.symbol}</td>
                      <td>{item.side}</td>
                      <td>{item.quantity}</td>
                      <td><Status value={item.status} /></td>
                      <td>{item.profit_loss == null ? 'Not yet calculated' : money(item.profit_loss, item.asset || 'USD')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </>}

      {active === 'wallet-credit' && <>
        <Heading
          title="Credit customer wallet"
          description="Add a wallet credit to a customer's account with a recorded reason and unique reference."
        />

        <Panel title="New wallet credit" description="Check the customer, asset and amount carefully before submitting.">
          <form className="admin-form" onSubmit={creditWallet}>
            <label>Customer
              <select value={creditForm.user_id} onChange={e => setCreditForm({ ...creditForm, user_id: e.target.value })} required>
                <option value="">Select customer</option>
                {customers.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.first_name || c.firstName || c.username || c.email} — ID {c.id}
                  </option>
                ))}
              </select>
            </label>

            <label>Wallet asset
              <input value={creditForm.asset} onChange={e => setCreditForm({ ...creditForm, asset: e.target.value.toUpperCase() })} required />
            </label>

            <label>Amount to credit
              <input type="number" min="0.00000001" step="any" value={creditForm.amount} onChange={e => setCreditForm({ ...creditForm, amount: e.target.value })} required />
            </label>

            <label>Reason for credit
              <textarea value={creditForm.reason} onChange={e => setCreditForm({ ...creditForm, reason: e.target.value })} placeholder="Explain why this wallet is being credited" required />
            </label>

            <div className="alert">
              Each credit request uses a newly generated reference. Only credit amounts that are properly authorised and supported by your records.
            </div>

            <button className="primary-btn" disabled={!customers.length}>
              Credit customer wallet <span>→</span>
            </button>
          </form>
        </Panel>
      </>}

      {active === 'payment-methods' && <>
        <Heading
          title="Crypto payment addresses"
          description="Add and manage the wallet addresses customers can use for deposits."
        />

        <div className="plans-admin-grid">
          <Panel title="Add payment address">
            <form className="admin-form" onSubmit={savePaymentMethod}>
              <label>Cryptocurrency
                <input value={methodForm.asset} onChange={e => setMethodForm({ ...methodForm, asset: e.target.value.toUpperCase() })} required />
              </label>
              <label>Network
                <input value={methodForm.network} onChange={e => setMethodForm({ ...methodForm, network: e.target.value.toUpperCase() })} required />
              </label>
              <label>Wallet address
                <textarea value={methodForm.wallet_address} onChange={e => setMethodForm({ ...methodForm, wallet_address: e.target.value })} required />
              </label>
              <label>Customer instructions
                <textarea value={methodForm.instructions} onChange={e => setMethodForm({ ...methodForm, instructions: e.target.value })} />
              </label>
              <button className="primary-btn">Add payment address <span>+</span></button>
            </form>
          </Panel>

          <Panel title="Saved payment addresses">
            {methods.length === 0 ? <Empty title="No payment addresses" /> : (
              <div className="plan-admin-list">
                {methods.map(method => (
                  <div className="plan-admin-item" key={method.id}>
                    <div>
                      <b>{method.asset} — {method.network}</b>
                      <small style={{ wordBreak: 'break-all' }}>{method.wallet_address}</small>
                      <Status value={method.status} />
                    </div>
                    <button className="table-action" onClick={() => togglePaymentMethod(method)}>
                      {method.status === 'active' ? 'Deactivate' : 'Activate'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      </>}

      {active === 'deposits' && <>
        <Heading title="Deposit requests" description="Review customer deposit submissions and update their status." />
        <Panel title="All deposit requests">
          <div className="alert">
            Verify each transaction independently on the correct blockchain and network before approving it.
          </div>
          {deposits.length === 0 ? <Empty title="No deposit requests" /> : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Customer</th><th>Asset</th><th>Amount</th><th>Transaction hash</th><th>Date</th><th>Status</th><th>Action</th></tr>
                </thead>
                <tbody>
                  {deposits.map(item => (
                    <tr key={item.id}>
                      <td>{item.username || item.email || `User ${item.user_id}`}</td>
                      <td>{item.asset}<small className="sub-cell">{item.network}</small></td>
                      <td>{money(item.amount, item.asset)}</td>
                      <td style={{ maxWidth: 180, wordBreak: 'break-all' }}>{item.transaction_hash || '—'}</td>
                      <td>{date(item.created_at)}</td>
                      <td><Status value={item.status} /></td>
                      <td>
                        {item.status === 'pending' && <>
                          <button className="table-action" onClick={() => reviewDeposit(item.id, 'approved')}>Approve</button>
                          {' '}
                          <button className="table-action" onClick={() => reviewDeposit(item.id, 'rejected')}>Reject</button>
                        </>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </>}

      {active === 'withdrawals' && <>
        <Heading title="Withdrawal requests" description="Review and process customer withdrawal requests." />
        <Panel title="All withdrawal requests">
          <div className="alert">
            Approving a request does not send cryptocurrency. Send the funds using your authorised wallet, then mark the request as completed.
          </div>
          {withdrawals.length === 0 ? <Empty title="No withdrawal requests" /> : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Customer</th><th>Asset</th><th>Amount</th><th>Destination</th><th>Date</th><th>Status</th><th>Action</th></tr>
                </thead>
                <tbody>
                  {withdrawals.map(item => (
                    <tr key={item.id}>
                      <td>{item.username || item.email || `User ${item.user_id}`}</td>
                      <td>{item.asset}<small className="sub-cell">{item.network}</small></td>
                      <td>{money(item.amount, item.asset)}</td>
                      <td style={{ maxWidth: 160, wordBreak: 'break-all' }}>{item.destination_address}</td>
                      <td>{date(item.created_at)}</td>
                      <td><Status value={item.status} /></td>
                      <td>
                        {item.status === 'pending' && <>
                          <button className="table-action" onClick={() => reviewWithdrawal(item.id, 'approved')}>Approve</button>
                          {' '}
                          <button className="table-action" onClick={() => reviewWithdrawal(item.id, 'rejected')}>Reject</button>
                        </>}
                        {item.status === 'approved' && <>
                          <button className="table-action" onClick={() => reviewWithdrawal(item.id, 'completed')}>Mark sent</button>
                          {' '}
                          <button className="table-action" onClick={() => reviewWithdrawal(item.id, 'rejected')}>Reject</button>
                        </>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </>}

      {active === 'news' && <AdminNewsPanel />}
      {active === 'audit' && <>
        <Heading title="Audit trail" description="Review recorded administrator and platform activity." />
        <Panel title="Activity records">
          {audit.length === 0 ? <Empty /> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Administrator</th><th>Action</th><th>Details</th><th>Date</th></tr></thead>
                <tbody>
                  {audit.map((item, index) => (
                    <tr key={item.id || index}>
                      <td>{item.actor_id || 'System'}</td>
                      <td><b>{item.action}</b></td>
                      <td>{item.details}</td>
                      <td>{date(item.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </>}
    </>
  );
}

function CustomerNewsPopup() {
  const [news, setNews] = useState([]);
  const [current, setCurrent] = useState(0);
  const [loading, setLoading] = useState(true);
  const [visible, setVisible] = useState(false);
  const origin = API.replace(/\/api$/, '');
  useEffect(() => {
    request('/news')
      .then(data => {
        const dismissed = JSON.parse(
          sessionStorage.getItem('nexavest_dismissed_news') || '[]'
        );
        const freshNews = (data.news || []).filter(
          item => !dismissed.includes(String(item.id))
        );
        setNews(freshNews);
        setVisible(freshNews.length > 0);
      })
      .catch(err => console.error('Could not load dashboard news:', err.message))
      .finally(() => setLoading(false));
  }, []);
  function closePopup() {
    const dismissed = JSON.parse(
      sessionStorage.getItem('nexavest_dismissed_news') || '[]'
    );
    const updated = [...dismissed, ...news.map(item => String(item.id))];
    sessionStorage.setItem('nexavest_dismissed_news', JSON.stringify(updated));
    setVisible(false);
  }
  if (loading || !visible || !news.length) return null;
  const item = news[current];
  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      zIndex: 99999,
      background: 'rgba(5, 12, 25, 0.78)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 18
    }}>
      <div style={{
        background: '#fff',
        color: '#172033',
        width: '100%',
        maxWidth: 560,
        maxHeight: '90vh',
        overflowY: 'auto',
        borderRadius: 18,
        position: 'relative',
        boxShadow: '0 25px 80px rgba(0,0,0,.3)'
      }}>
        <button
          type="button"
          onClick={closePopup}
          aria-label="Close announcement"
          style={{
            position: 'absolute',
            right: 14,
            top: 14,
            zIndex: 2,
            border: 0,
            borderRadius: 50,
            width: 38,
            height: 38,
            background: '#fff',
            color: '#111',
            fontSize: 24,
            cursor: 'pointer',
            boxShadow: '0 2px 10px rgba(0,0,0,.15)'
          }}
        >
          ×
        </button>
        {item.image_url && (
          <img
            src={item.image_url.startsWith("http") ? item.image_url : `http://localhost:5000/${item.image_url.replace(/^\/+/, "")}` }
            alt={item.title}
            style={{
              width: '100%',
              maxHeight: 260,
              objectFit: 'cover',
              display: 'block'
            }}
          />
        )}
        <div style={{ padding: 26 }}>
          <div style={{
            color: '#159568',
            fontSize: 12,
            fontWeight: 800,
            letterSpacing: 1.2,
            marginBottom: 10
          }}>
            NEXAVEST ANNOUNCEMENT
          </div>
          <h2 style={{ margin: '0 0 14px', fontSize: 25 }}>
            {item.title}
          </h2>
          <p style={{
            whiteSpace: 'pre-wrap',
            lineHeight: 1.8,
            color: '#4b5563',
            margin: 0
          }}>
            {item.content}
          </p>
          <small style={{
            display: 'block',
            color: '#9299a5',
            marginTop: 18
          }}>
            {item.created_at || ''}
          </small>
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            marginTop: 24
          }}>
            <span style={{ fontSize: 13, color: '#777' }}>
              Announcement {current + 1} of {news.length}
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              {news.length > 1 && (
                <button
                  type="button"
                  onClick={() => setCurrent((current - 1 + news.length) % news.length)}
                  className="table-action"
                >
                  Previous
                </button>
              )}
              {current < news.length - 1 ? (
                <button
                  type="button"
                  className="primary-btn"
                  onClick={() => setCurrent(current + 1)}
                >
                  Next
                </button>
              ) : (
                <button
                  type="button"
                  className="primary-btn"
                  onClick={closePopup}
                >
                  Close announcement
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
function CustomerPanel({ user, active, setActive }) {
  const [plans, setPlans] = useState([]);
  const [methods, setMethods] = useState([]);
  const [balances, setBalances] = useState([]);
  const [investmentWallets, setInvestmentWallets] = useState([]);
  const [deposits, setDeposits] = useState([]);
  const [withdrawals, setWithdrawals] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [investments, setInvestments] = useState([]);
  const [summaryByAsset, setSummaryByAsset] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [statusNotification, setStatusNotification] = useState('');
  const previousRequestStatuses = useRef(null);
  const [investing, setInvesting] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [investmentAmount, setInvestmentAmount] = useState('');
  const [selectedAsset, setSelectedAsset] = useState('');

  const [depositForm, setDepositForm] = useState({
    payment_method_id: '',
    amount: '',
    transaction_hash: '',
    proof_url: ''
  });

  const [withdrawForm, setWithdrawForm] = useState({
    asset: '',
    network: '',
    amount: '',
    destination_address: ''
  });

  async function loadData(isBackground = false) {
    if (!isBackground) {
      setLoading(true);
      setError('');
    }

    try {
      const results = await Promise.all([
        request('/plans'),
        request('/payment-methods'),
        request('/wallet/balances'),
        request('/deposits'),
        request('/withdrawals'),
        request('/wallet/transactions'),
        request('/investment-wallets')
      ]);

      const latestDeposits = results[3].deposits || [];
      const latestWithdrawals = results[4].withdrawals || [];
      const currentStatuses = {};
      latestDeposits.forEach(item => {
        currentStatuses['deposit-' + item.id] = item.status;
      });
      latestWithdrawals.forEach(item => {
        currentStatuses['withdrawal-' + item.id] = item.status;
      });
      if (previousRequestStatuses.current) {
        const changes = [];
        Object.keys(currentStatuses).forEach(key => {
          const oldStatus = previousRequestStatuses.current[key];
          const newStatus = currentStatuses[key];
          if (oldStatus && oldStatus !== newStatus) {
            const parts = key.split('-');
            const type = parts[0] === 'deposit' ? 'Deposit' : 'Withdrawal';
            changes.push(type + ' #' + parts[1] + ' status changed to ' + String(newStatus).toUpperCase());
          }
        });
        if (changes.length) {
          setStatusNotification(changes.join(' • '));
        }
      }
      previousRequestStatuses.current = currentStatuses;
      setPlans(results[0].plans || []);
      setMethods(results[1].paymentMethods || []);
      setBalances(results[2].balances || []);
      setDeposits(latestDeposits);
      setWithdrawals(latestWithdrawals);
      setTransactions(results[5].transactions || []);

      const wallets = results[6].balances || [];
      setInvestmentWallets(wallets);

      if (!selectedAsset && wallets.length) {
        setSelectedAsset(String(wallets[0].asset).toUpperCase());
      }

      try {
        const investmentData = await request('/investments');
        setInvestments(investmentData.investments || []);
        setSummaryByAsset(investmentData.summaryByAsset || []);
      } catch (investmentError) {
        setInvestments([]);
        setSummaryByAsset([]);
        console.error('Could not load investments:', investmentError.message);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  const activePlans = plans.filter(plan => plan.status === 'active');
  const availableWallets = investmentWallets.length ? investmentWallets : balances;

  const selectedWallet = availableWallets.find(
    item => String(item.asset).toUpperCase() === String(selectedAsset).toUpperCase()
  );

  const selectedBalance = Number(selectedWallet ? selectedWallet.balance : 0);

  const selectedMethod = methods.find(
    item => String(item.id) === String(depositForm.payment_method_id)
  );

  async function submitInvestment(event) {
    event.preventDefault();
    if (!selectedPlan) return;

    setError('');
    setNotice('');

    const amount = Number(investmentAmount);
    const minimum = Number(selectedPlan.minimum_amount || 0);
    const asset = String(selectedAsset || '').trim().toUpperCase();

    if (!asset) {
      setError('Select the wallet asset you want to invest with.');
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter a valid investment amount.');
      return;
    }

    if (amount < minimum) {
      setError(`The minimum investment for this plan is ${money(minimum, asset)}.`);
      return;
    }

    if (amount > selectedBalance) {
      setError(`Your ${asset} wallet has ${money(selectedBalance, asset)}, but this investment requires ${money(amount, asset)}. Please fund this wallet first.`);
      return;
    }

    setInvesting(true);

    try {
      const reference = `NV${Date.now()}${Math.random().toString(36).slice(2, 10)}`;

      const result = await request('/investments', {
        method: 'POST',
        body: JSON.stringify({
          plan_id: selectedPlan.id,
          amount,
          asset,
          reference
        })
      });

      setSelectedPlan(null);
      setInvestmentAmount('');
      setNotice(result.message || `Your ${asset} investment has been created successfully.`);
      await loadData();
      setActive('investments');
    } catch (err) {
      setError(err.message);
    } finally {
      setInvesting(false);
    }
  }

  async function submitDeposit(event) {
    event.preventDefault();
    setError('');
    setNotice('');

    try {
      await request('/deposits', {
        method: 'POST',
        body: JSON.stringify({
          ...depositForm,
          amount: Number(depositForm.amount),
          payment_method_id: Number(depositForm.payment_method_id)
        })
      });

      setDepositForm({
        payment_method_id: '',
        amount: '',
        transaction_hash: '',
        proof_url: ''
      });

      setNotice('Your deposit request has been submitted for review. Your wallet will be credited after verification and approval.');
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function submitWithdrawal(event) {
    event.preventDefault();
    setError('');
    setNotice('');

    try {
      await request('/withdrawals', {
        method: 'POST',
        body: JSON.stringify({
          ...withdrawForm,
          amount: Number(withdrawForm.amount)
        })
      });

      setWithdrawForm({
        asset: '',
        network: '',
        amount: '',
        destination_address: ''
      });

      setNotice('Your withdrawal request has been submitted.');
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  function downloadStatement() {
    const rows = [
      ['Record Type', 'Reference / Name', 'Asset', 'Amount', 'Status', 'Date']
    ];
    deposits.forEach(item => rows.push([
      'Deposit', item.id || '', item.asset || '',
      item.amount || 0, item.status || '', item.created_at || ''
    ]));
    withdrawals.forEach(item => rows.push([
      'Withdrawal', item.id || '', item.asset || '',
      item.amount || 0, item.status || '', item.created_at || ''
    ]));
    investments.forEach(item => rows.push([
      'Investment', item.plan_name || item.name || item.id || '',
      item.asset || 'USD', item.amount || 0,
      item.status || '', item.created_at || ''
    ]));
    transactions.forEach(item => rows.push([
      item.type || 'Transaction', item.reference || item.id || '',
      item.asset || '', item.amount || 0,
      item.status || '', item.created_at || ''
    ]));
    const csv = rows.map(row =>
      row.map(value => '"' + String(value == null ? '' : value).replace(/"/g, '""') + '"').join(',')
    ).join(String.fromCharCode(10));
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'NexaVest-Account-Statement.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setNotice('Your account statement has been downloaded.');
  }
  function copyAddress(address) {    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(address)
        .then(() => setNotice('Wallet address copied.'))
        .catch(() => window.prompt('Copy this wallet address:', address));
    } else {
      window.prompt('Copy this wallet address:', address);
    }
  }

  if (loading) {
    return (
      <div className="loading-screen">
        <Brand small />
        <p>Loading your account...</p>
      </div>
    );
  }

  const totalBalances = balances.length;
  const walletsWithBalances = balances.filter(item => Number(item.balance) > 0);
  const pendingRequests = deposits.filter(item => item.status === 'pending').length
    + withdrawals.filter(item => item.status === 'pending').length;
  const withdrawalsByAsset = withdrawals
    .filter(item => String(item.status).toLowerCase() === 'completed')
    .reduce((groups, item) => {
      const asset = String(item.asset || 'USD').toUpperCase();
      groups[asset] = (groups[asset] || 0) + Number(item.amount || 0);
      return groups;
    }, {});

  return (
    <>
      <Alert message={error} />
      <Alert message={notice} success />
      {statusNotification && (
        <div className='success-alert' style={{
          marginBottom: 18,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12
        }}>
          <span><b>Account update:</b> {statusNotification}</span>
          <button className='table-action' onClick={() => setStatusNotification('')}>Dismiss</button>
        </div>
      )}

      {active === 'overview' && <>
        <Heading
          eyebrow="CUSTOMER WORKSPACE"
          title={`Welcome${user.firstName ? `, ${user.firstName}` : ''}`}
          description="Here is an overview of your NexaVest account."
        />

        <div className="welcome-banner">
          <div>
            <div className="eyebrow">YOUR ACCOUNT</div>
            <h2>Manage your account in one place.</h2>
            <p>View balances, submit deposits and manage your investments.</p>
            <button className="light-btn" onClick={() => setActive('wallet')}>
              View my wallet <span>→</span>
            </button>
          </div>

          <div className="banner-art">
            <div className="orb orb-one" />
            <div className="orb orb-two" />
            <div className="banner-card" style={{ maxHeight: 190, overflowY: 'auto', minWidth: 180 }}>
              <small>AVAILABLE WALLET BALANCES</small>
              {walletsWithBalances.length === 0 ? (
                <b style={{ display: 'block', marginTop: 12 }}>No available funds</b>
              ) : (
                <div style={{ marginTop: 10 }}>
                  {walletsWithBalances.map((item, index) => (
                    <div key={`${item.asset}-${index}`} style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 12,
                      padding: '7px 0',
                      borderBottom: '1px solid rgba(255,255,255,0.15)'
                    }}>
                      <span style={{ fontSize: 11, fontWeight: 700 }}>{String(item.asset).toUpperCase()}</span>
                      <b style={{ fontSize: 14, textAlign: 'right' }}>{money(item.balance, item.asset)}</b>
                    </div>
                  ))}
                </div>
              )}
              <span style={{ display: 'block', marginTop: 9 }}>Your available wallet funds</span>
            </div>
          </div>
        </div>

        <div className="stat-grid" style={{ marginTop: 20 }}>
          <Stat label="Wallet assets" value={totalBalances} icon="◉" note={`${walletsWithBalances.length} with available funds`} />
          <Stat label="My investments" value={investments.length} icon="◆" note="Investment records" />
          <Stat label="Transactions" value={transactions.length} icon="☷" note="Wallet activity records" />
          <Stat label="Pending requests" value={pendingRequests} icon="◷" note="Deposits and withdrawals" />
        </div>

        <div className="section-title"><h3>Quick actions</h3></div>
        <div className="feature-grid">
          <div className="feature-card">
            <span>◈</span><h3>Investment plans</h3>
            <p>Explore the investment plans currently available on NexaVest.</p>
            <button onClick={() => setActive('plans')}>Explore plans →</button>
          </div>
          <div className="feature-card">
            <span>◆</span><h3>My investments</h3>
            <p>View your investment records and their current status.</p>
            <button onClick={() => setActive('investments')}>View investments →</button>
          </div>
          <div className="feature-card">
            <span>↓</span><h3>Make a deposit</h3>
            <p>Submit your payment details to fund your wallet.</p>
            <button onClick={() => setActive('deposit')}>Make deposit →</button>
          </div>
        </div>

        <div className="section-title"><h3>Recent activity</h3></div>
        <Panel title="Latest transactions">
          {transactions.length === 0 ? <Empty /> : <TransactionTable items={transactions.slice(0, 5)} />}
        </Panel>
      </>}

      {active === 'plans' && <>
        <Heading
          title="Investment plans"
          description="Choose an available plan and select which wallet asset you want to use."
          action={<button className="table-action" onClick={loadData}>Refresh plans ↻</button>}
        />

        <div className="success-alert" style={{ marginBottom: 18 }}>
          <b>Your available wallet balances:</b>
          {availableWallets.length ? availableWallets.map((item, index) => (
            <div key={`${item.asset}-${index}`}>{item.asset}: <b>{money(item.balance, item.asset)}</b></div>
          )) : <div>No available balances. Fund your wallet before investing.</div>}
        </div>

        {activePlans.length === 0 ? <Empty title="No plans available" /> : (
          <div className="customer-plan-grid">
            {activePlans.map(plan => (
              <div className="customer-plan" key={plan.id}>
                <div className="plan-icon">◈</div>
                <span className="eyebrow green">{plan.category || 'NEXAVEST PLAN'}</span>
                <h3>{plan.name}</h3>
                <p>{plan.description}</p>
                <div className="plan-meta">
                  <div><small>Minimum amount</small><b>{plan.minimum_amount} asset units</b></div>
                  <div><small>Duration</small><b>{plan.term || plan.duration || 'As stated'}</b></div>
                </div>
                <div className="plan-footer">
                  <span>Plan information</span><Status value={plan.status} />
                </div>
                <button
                  className="primary-btn"
                  style={{ width: '100%', marginTop: 15 }}
                  onClick={() => {
                    setSelectedPlan(plan);
                    setInvestmentAmount(String(plan.minimum_amount || ''));
                    const firstAvailable = availableWallets.find(w => Number(w.balance) > 0);
                    setSelectedAsset(firstAvailable ? String(firstAvailable.asset).toUpperCase() : '');
                    setError('');
                    setNotice('');
                  }}
                >
                  Invest Now <span>→</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </>}

      {active === 'investments' && <>
        <Heading
          title="My investments"
          description="Review your investment records and balances by asset."
          action={<button className="table-action" onClick={loadData}>Refresh ↻</button>}
        />

        <div className="stat-grid">
          <Stat label="Investment records" value={investments.length} icon="◆" />
          <Stat label="Wallet assets" value={totalBalances} icon="◉" />
          <Stat label="Open investments" value={investments.filter(i => String(i.status).toLowerCase() === 'active').length} icon="↗" />
          <Stat label="Completed investments" value={investments.filter(i => String(i.status).toLowerCase() === 'completed').length} icon="☷" />
        </div>

        {summaryByAsset.length > 0 && (
          <Panel title="Investment totals by asset" description="Different currencies are shown separately and are not added together.">
            <div className="customer-plan-grid">
              {summaryByAsset.map((item, index) => (
                <div className="customer-plan" key={`${item.asset}-${index}`}>
                  <span className="eyebrow green">{item.asset || 'ASSET'}</span>
                  <h3>{money(item.totalInvested ?? item.total_invested ?? 0, item.asset)}</h3>
                  <p>Total invested</p>
                  <div className="plan-meta">
                    <div>
                      <small>Current recorded value</small>
                      <b>{money(item.currentValue ?? item.current_value ?? 0, item.asset)}</b>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        )}

        <Panel title="Investment history" description="These records show investments created from your wallet.">
          {investments.length === 0 ? (
            <Empty title="You have no investments yet" message="Visit Investment Plans, choose an available plan and click Invest Now to get started." />
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Investment</th><th>Asset</th><th>Amount invested</th><th>Current value</th><th>Status</th><th>Start date</th><th>Maturity date</th></tr></thead>
                <tbody>
                  {investments.map((item, index) => (
                    <tr key={item.id || index}>
                      <td>
                        <b>{item.plan_name || item.name || `Investment ${item.id}`}</b>
                        <small className="sub-cell">Investment ID: {item.id}</small>
                      </td>
                      <td>{item.asset || 'USD'}</td>
                      <td>{money(item.amount, item.asset || 'USD')}</td>
                      <td>{money(item.current_value ?? item.amount, item.asset || 'USD')}</td>
                      <td><Status value={item.status} /></td>
                      <td>{date(item.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <div style={{ marginTop: 18 }}>
          <button className="primary-btn" onClick={() => setActive('plans')}>Explore investment plans <span>→</span></button>
        </div>
      </>}

      {active === 'wallet' && <>
        <Heading title="My wallet" description="View your available cryptocurrency balances." action={<button className="table-action" onClick={loadData}>Refresh ↻</button>} />
        {balances.length === 0 ? (
          <Panel title="Wallet balances"><Empty title="No wallet balances yet" message="Approved deposits will appear here." /></Panel>
        ) : (
          <div className="customer-plan-grid">
            {balances.map((item, index) => (
              <div className="customer-plan" key={`${item.asset}-${index}`}>
                <div className="plan-icon">◉</div>
                <span className="eyebrow green">AVAILABLE BALANCE</span>
                <h3>{item.asset}</h3>
                <strong style={{ font: '800 24px Manrope', color: '#132940' }}>{money(item.balance, item.asset)}</strong>
                <div className="plan-footer"><span>Account wallet</span><span className="good">● Available</span></div>
              </div>
            ))}
          </div>
        )}
        <div className="section-title"><h3>Wallet transactions</h3></div>
        <Panel title="Recent wallet activity">
          {transactions.length === 0 ? <Empty /> : <TransactionTable items={transactions.slice(0, 10)} />}
        </Panel>
      </>}

      {active === 'deposit' && <>
        <Heading title="Make a deposit" description="Choose bank transfer or an available cryptocurrency payment method." />
        <div style={{
          background: "#ffffff",
          border: "1px solid #e5eaf0",
          borderRadius: 16,
          padding: 26,
          marginBottom: 24,
          boxShadow: "0 5px 20px rgba(15, 35, 60, 0.04)"
        }}>
          <div style={{
            display: "flex",
            alignItems: "center",
            gap: 14,
            marginBottom: 22
          }}>
            <div style={{
              width: 52,
              height: 52,
              borderRadius: 13,
              background: "#edf3fa",
              color: "#173b63",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 25
            }}>
              ▤
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#64748b", letterSpacing: 1 }}>
                PAYMENT METHOD
              </div>
              <h3 style={{ margin: "5px 0", color: "#142c46", fontSize: 20 }}>
                Bank Transfer
              </h3>
            </div>
            <div style={{
              marginLeft: "auto",
              background: "#eaf7ef",
              color: "#16834a",
              padding: "7px 12px",
              borderRadius: 20,
              fontSize: 11,
              fontWeight: 700
            }}>
              AVAILABLE
            </div>
          </div>
          <div style={{
            background: "#f7f9fc",
            border: "1px solid #e9eef4",
            borderRadius: 12,
            padding: 22
          }}>
            <h3 style={{ color: "#142c46", margin: "0 0 9px", fontSize: 17 }}>
              Fund your NexaVest wallet
            </h3>
            <p style={{
              color: "#64748b",
              fontSize: 14,
              lineHeight: 1.8,
              margin: "0 0 20px"
            }}>
              To make a bank transfer, request our official bank account details
              from the NexaVest support team. Our team will provide the payment
              instructions privately.
            </p>
            <div style={{
              background: "#ffffff",
              border: "1px solid #e3e9f0",
              borderRadius: 10,
              padding: 16,
              marginBottom: 20
            }}>
              <div style={{
                fontSize: 11,
                color: "#8290a1",
                fontWeight: 700,
                letterSpacing: 0.8,
                marginBottom: 7
              }}>
                OFFICIAL SUPPORT EMAIL
              </div>
              <div style={{
                color: "#173b63",
                fontSize: 16,
                fontWeight: 700,
                wordBreak: "break-word"
              }}>
                tradebroker059@gmail.com
              </div>
            </div>
            <a
              href="https://mail.google.com/mail/?view=cm&fs=1&to=tradebroker059@gmail.com&su=NexaVest%20Bank%20Transfer%20Request&body=Hello%20NexaVest%20Support%2C%0A%0AI%20would%20like%20to%20fund%20my%20NexaVest%20wallet.%20Please%20provide%20the%20official%20bank%20account%20details.%0A%0ARegistered%20email%3A%20%0ADeposit%20amount%3A%20%0A%0AThank%20you."
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 10,
                background: "#173b63",
                color: "#ffffff",
                padding: "14px 22px",
                borderRadius: 9,
                textDecoration: "none",
                fontWeight: 700,
                fontSize: 14,
                width: "100%",
                boxSizing: "border-box"
              }}
            >
              Request Bank Details <span>→</span>
            </a>
          </div>
          <div style={{
            display: "flex",
            gap: 12,
            alignItems: "flex-start",
            marginTop: 20,
            color: "#64748b",
            fontSize: 12,
            lineHeight: 1.7
          }}>
            <span style={{ color: "#16834a", fontSize: 17 }}>✓</span>
            <span>
              For your security, only transfer funds to account details
              provided through official NexaVest support. Your wallet will
              be credited only after the payment has been received and verified.
            </span>
          </div>
        </div>        <div className="plans-admin-grid">
          <Panel title="Available payment addresses" description="Use the exact cryptocurrency and network shown">
            {methods.length === 0 ? <Empty title="No payment methods available" /> : (
              <div className="plan-admin-list">
                {methods.map(method => (
                  <div className="plan-admin-item" key={method.id}>
                    <div>
                      <b>{method.asset} — {method.network}</b>
                      <small style={{ wordBreak: 'break-all' }}>{method.wallet_address}</small>
                      {method.instructions && <small>{method.instructions}</small>}
                    </div>
                    <button className="table-action" onClick={() => copyAddress(method.wallet_address)}>Copy address</button>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel title="Submit deposit details" description="After sending your payment, submit the details below">
            <form className="admin-form" onSubmit={submitDeposit}>
              <label>Payment address
                <select value={depositForm.payment_method_id} onChange={e => setDepositForm({ ...depositForm, payment_method_id: e.target.value })} required>
                  <option value="">Select payment method</option>
                  {methods.map(m => <option value={m.id} key={m.id}>{m.asset} — {m.network}</option>)}
                </select>
              </label>

              {selectedMethod && (
                <div className="success-alert" style={{ wordBreak: 'break-all' }}>
                  Send only {selectedMethod.asset} using {selectedMethod.network}.
                  <br />Address: {selectedMethod.wallet_address}
                </div>
              )}

              <label>Amount
                <input type="number" min="0.00000001" step="any" value={depositForm.amount} onChange={e => setDepositForm({ ...depositForm, amount: e.target.value })} required />
              </label>
              <label>Transaction hash
                <textarea value={depositForm.transaction_hash} onChange={e => setDepositForm({ ...depositForm, transaction_hash: e.target.value })} required />
              </label>
              <label>Proof URL (optional)
                <input value={depositForm.proof_url} onChange={e => setDepositForm({ ...depositForm, proof_url: e.target.value })} />
              </label>
              <div className="alert">Your deposit remains pending until the administrator verifies and approves the payment.</div>
              <button className="primary-btn" disabled={methods.length === 0}>Submit deposit <span>→</span></button>
            </form>
          </Panel>
        </div>

        <div className="section-title"><h3>My deposit requests</h3></div>
        <Panel title="Deposit history">
          {deposits.length === 0 ? <Empty /> : <DepositTable items={deposits} />}
        </Panel>
      </>}

      {active === 'withdraw' && <>
        <Heading title="Withdraw funds" description="Submit a request to withdraw cryptocurrency from your wallet." />
        <div className="plans-admin-grid">
          <Panel title="Request withdrawal" description="Enter the destination wallet and amount">
            <form className="admin-form" onSubmit={submitWithdrawal}>
              <label>Asset
                <select value={withdrawForm.asset} onChange={e => {
                  const selected = balances.find(b => b.asset === e.target.value);
                  setWithdrawForm({
                    ...withdrawForm,
                    asset: e.target.value,
                    network: selected ? (selected.network || '') : ''
                  });
                }} required>
                  <option value="">Select asset</option>
                  {balances.filter(i => Number(i.balance) > 0).map(i => <option key={i.asset} value={i.asset}>{i.asset}</option>)}
                </select>
              </label>
              <label>Network
                <input value={withdrawForm.network} onChange={e => setWithdrawForm({ ...withdrawForm, network: e.target.value.toUpperCase() })} required />
              </label>
              <label>Amount
                <input type="number" min="0.00000001" step="any" value={withdrawForm.amount} onChange={e => setWithdrawForm({ ...withdrawForm, amount: e.target.value })} required />
              </label>
              <label>Destination wallet address
                <textarea value={withdrawForm.destination_address} onChange={e => setWithdrawForm({ ...withdrawForm, destination_address: e.target.value })} required />
              </label>
              <div className="alert">Check the asset and network carefully. Incorrect wallet details may result in permanent loss of funds.</div>
              <button className="primary-btn">Submit withdrawal <span>→</span></button>
            </form>
          </Panel>

          <Panel title="Available balances">
            {balances.length === 0 ? <Empty /> : (
              <div className="plan-admin-list">
                {balances.map((item, index) => (
                  <div className="plan-admin-item" key={`${item.asset}-${index}`}>
                    <div><b>{item.asset}</b><small>{money(item.balance, item.asset)}</small></div>
                    <button className="table-action" onClick={() => setWithdrawForm({ ...withdrawForm, asset: item.asset, network: item.network || '' })}>Select</button>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>

        <div className="section-title"><h3>My withdrawal requests</h3></div>
        <Panel title="Withdrawal history">
          {withdrawals.length === 0 ? <Empty /> : <WithdrawalTable items={withdrawals} />}
        </Panel>
      </>}

      {active === 'news' && <CustomerNewsPanel />}

      {active === 'transactions' && <>
        <Heading title="Transaction history" description="Review deposits, withdrawals and other wallet activity." action={<button className="table-action" onClick={loadData}>Refresh ↻</button>} />
        <Panel title="All transactions">
          {transactions.length === 0 ? <Empty /> : <TransactionTable items={transactions} />}
        </Panel>
      </>}

      {active === 'profile' && <>
        <Heading title="My profile" description="Your NexaVest account information." />
        <div className="panel profile-panel">
          <div className="profile-avatar">{(user.firstName || user.username || 'N').charAt(0).toUpperCase()}</div>
          <div>
            <div className="eyebrow green">CUSTOMER ACCOUNT</div>
            <h2>{user.firstName || ''} {user.lastName || ''}</h2>
            <p>{user.email}</p>
            <div className="profile-details">
              <div><small>Username</small><b>{user.username || '—'}</b></div>
              <div><small>Account status</small><b className="good">{user.status || 'Active'}</b></div>
              <div><small>Account type</small><b>{user.role || 'Customer'}</b></div>
            </div>
          </div>
        </div>
      </>}

      {selectedPlan && (
        <div
          role="presentation"
          onClick={e => {
            if (e.target === e.currentTarget && !investing) setSelectedPlan(null);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1000,
            background: 'rgba(5, 20, 35, 0.72)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20
          }}
        >
          <div className="panel" style={{ width: '100%', maxWidth: 470, padding: 26, background: '#fff', borderRadius: 14 }}>
            <div className="eyebrow green">CONFIRM YOUR INVESTMENT</div>
            <h2 style={{ marginTop: 8 }}>{selectedPlan.name}</h2>
            <p className="muted">{selectedPlan.description}</p>

            <div className="stat-grid" style={{ margin: '18px 0' }}>
              <Stat label="Minimum amount" value={`${selectedPlan.minimum_amount} units`} icon="◆" />
              <Stat label="Selected wallet balance" value={money(selectedBalance, selectedAsset || 'USD')} icon="◉" />
            </div>

            <form className="admin-form" onSubmit={submitInvestment}>
              <label>Choose wallet asset
                <select value={selectedAsset} onChange={e => setSelectedAsset(e.target.value)} required>
                  <option value="">Select asset</option>
                  {availableWallets.map(item => (
                    <option key={item.asset} value={String(item.asset).toUpperCase()}>
                      {item.asset} — Available: {money(item.balance, item.asset)}
                    </option>
                  ))}
                </select>
              </label>

              <label>Investment amount ({selectedAsset || 'asset'})
                <input type="number" min={selectedPlan.minimum_amount || '0.00000001'} step="any" value={investmentAmount} onChange={e => setInvestmentAmount(e.target.value)} placeholder="Enter amount to invest" required />
              </label>

              <div className="success-alert">
                The amount will be deducted from your selected {selectedAsset || 'wallet'} balance when the investment is successfully created. Your wallet balance and investment record will use the same asset.
              </div>

              <button className="primary-btn" type="submit" disabled={investing || !selectedAsset || availableWallets.length === 0}>
                {investing ? 'Processing investment...' : 'Confirm Investment'}
                <span>→</span>
              </button>

              <button type="button" className="table-action" style={{ width: '100%', marginTop: 10 }} disabled={investing} onClick={() => setSelectedPlan(null)}>Cancel</button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

function TransactionTable({ items }) {
  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th>Type</th><th>Asset</th><th>Amount</th><th>Reference</th><th>Status</th><th>Date</th></tr></thead>
        <tbody>
          {items.map((item, index) => (
            <tr key={item.id || index}>
              <td><b>{item.type || 'Transaction'}</b></td>
              <td>{item.asset || '—'}</td>
              <td>{money(item.amount, item.asset || 'USD')}</td>
              <td>{item.reference || '—'}</td>
              <td><Status value={item.status} /></td>
              <td>{date(item.created_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DepositTable({ items }) {
  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th>Asset</th><th>Amount</th><th>Transaction hash</th><th>Date</th><th>Status</th><th>Admin note</th></tr></thead>
        <tbody>
          {items.map(item => (
            <tr key={item.id}>
              <td>{item.asset}<small className="sub-cell">{item.network}</small></td>
              <td>{money(item.amount, item.asset)}</td>
              <td style={{ maxWidth: 170, wordBreak: 'break-all' }}>{item.transaction_hash}</td>
              <td>{date(item.created_at)}</td>
              <td><Status value={item.status} /></td>
              <td>{item.admin_note || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function WithdrawalTable({ items }) {
  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th>Asset</th><th>Amount</th><th>Destination</th><th>Date</th><th>Status</th><th>Admin note</th></tr></thead>
        <tbody>
          {items.map(item => (
            <tr key={item.id}>
              <td>{item.asset}<small className="sub-cell">{item.network}</small></td>
              <td>{money(item.amount, item.asset)}</td>
              <td style={{ maxWidth: 170, wordBreak: 'break-all' }}>{item.destination_address}</td>
              <td>{date(item.created_at)}</td>
              <td><Status value={item.status} /></td>
              <td>{item.admin_note || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [active, setActiveState] = useState(() => {
    return sessionStorage.getItem('nexavest_active_page') || 'overview';
  });
  const [checking, setChecking] = useState(true);
  function setActive(page) {
    sessionStorage.setItem('nexavest_active_page', page);
    setActiveState(page);
  }
  useEffect(() => {
    async function restoreSession() {
      const token = sessionStorage.getItem('nexavest_token');
      if (!token) {
        setChecking(false);
        return;
      }
      try {
        const data = await request('/auth/me');
        const restoredUser = data.user || data;
        setUser(restoredUser);
        sessionStorage.setItem('nexavest_user', JSON.stringify(restoredUser));
      } catch (err) {
        sessionStorage.removeItem('nexavest_token');
        sessionStorage.removeItem('nexavest_user');
        sessionStorage.removeItem('nexavest_active_page');
      } finally {
        setChecking(false);
      }
    }
    restoreSession();
  }, []);
  function logout() {
    sessionStorage.removeItem('nexavest_token');
    sessionStorage.removeItem('nexavest_user');
    sessionStorage.removeItem('nexavest_active_page');
    setUser(null);
    setActiveState('overview');
  }
  // Automatically sign out after 30 minutes without user activity.
  useEffect(() => {
    if (!user) return;

    const INACTIVITY_LIMIT = 30 * 60 * 1000;
    let inactivityTimer;

    function logoutAfterInactivity() {
      sessionStorage.removeItem('nexavest_token');
      sessionStorage.removeItem('nexavest_user');
      sessionStorage.removeItem('nexavest_active_page');

      setUser(null);
      setActiveState('overview');
    }

    function resetInactivityTimer() {
      clearTimeout(inactivityTimer);
      inactivityTimer = setTimeout(
        logoutAfterInactivity,
        INACTIVITY_LIMIT
      );
    }

    const activityEvents = [
      'mousemove',
      'mousedown',
      'keydown',
      'scroll',
      'touchstart',
      'click',
      'pointerdown'
    ];

    activityEvents.forEach(event => {
      window.addEventListener(event, resetInactivityTimer, {
        passive: true
      });
    });

    resetInactivityTimer();

    return () => {
      clearTimeout(inactivityTimer);

      activityEvents.forEach(event => {
        window.removeEventListener(event, resetInactivityTimer);
      });
    };
  }, [user]);

  if (checking) {
    return (
      <div className="loading-screen">
        <Brand small />
        <p>Preparing your NexaVest account...</p>
      </div>
    );
  }
  if (!user) return <Auth onLogin={setUser} />;
  return (
    <AppShell
      user={user}
      active={active}
      setActive={setActive}
      logout={logout}
    >
      {user.role === 'admin' ? (
        <AdminPanel user={user} active={active} />
      ) : (
        <>
          <CustomerNewsPopup />
          <CustomerPanel
            user={user}
            active={active}
            setActive={setActive}
          />
        </>
      )}
    </AppShell>
  );
}






