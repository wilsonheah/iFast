import React, { useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import * as XLSX from 'xlsx'
import {
  Activity, AlertTriangle, ArrowRight, BarChart3, Bell, BookOpen, BriefcaseBusiness,
  CalendarDays, Check, CheckCircle2, ChevronDown, ClipboardCheck, Copy, Download,
  FileSpreadsheet, FileText, Filter, Gauge, HelpCircle, LayoutDashboard, Lightbulb, Link2, LockKeyhole,
  Menu, MessageCircle, MoreHorizontal, PieChart, Plus, Search, Send, Settings2,
  ShieldCheck, Sparkles, Target, Users, WalletCards, X, Zap
} from 'lucide-react'
import './styles.css'

type Severity = 'High' | 'Medium' | 'Low'
type Client = { id: string; name: string; initials: string; age: number; risk: string; value: number; review: string; warning: boolean; color: string; lastMeeting: string; nextFollowUp: string }
type Insight = { severity: Severity; title: string; evidence: string; action: string }
type ImportedHolding = { clientName: string; holding: string; assetClass: string; value: number; currency: string; risk: number; fee: number }
type ImportedPortfolio = { fileName: string; holdings: ImportedHolding[]; clients: string[]; totalValue: number; weightedFee: number; usdExposure: number; concentration: number }

const clients: Client[] = [
  { id: 'melissa', name: 'Melissa Tan', initials: 'MT', age: 42, risk: 'Moderate', value: 180000, review: 'Due in 12 days', warning: true, color: '#d7f6ea', lastMeeting: '14 May 2024', nextFollowUp: '28 May 2024' },
  { id: 'jason', name: 'Jason Lim', initials: 'JL', age: 36, risk: 'Growth', value: 246500, review: 'Up to date', warning: false, color: '#e8e7ff', lastMeeting: '20 May 2024', nextFollowUp: '03 Jun 2024' },
  { id: 'priya', name: 'Priya Nair', initials: 'PN', age: 58, risk: 'Conservative', value: 412000, review: 'Due in 4 days', warning: true, color: '#fff0d8', lastMeeting: '02 May 2024', nextFollowUp: '24 May 2024' },
]

const holdings = [
  { name: 'LionGlobal Infinity US 500 Stock Index', class: 'Equity', value: 72000, currency: 'USD', risk: 5, fee: 0.48, color: '#5b65e8' },
  { name: 'Nikko AM Shenton Income Fund', class: 'Fixed income', value: 45000, currency: 'SGD', risk: 2, fee: 0.65, color: '#27b78b' },
  { name: 'iFAST Global Select Asia Growth', class: 'Equity', value: 36000, currency: 'USD', risk: 6, fee: 0.82, color: '#ef9f56' },
  { name: 'Fullerton Cash Fund', class: 'Cash', value: 18000, currency: 'SGD', risk: 1, fee: 0.20, color: '#a8b4c9' },
  { name: 'Schroder ISF Global Sustainable Growth', class: 'Equity', value: 9000, currency: 'EUR', risk: 5, fee: 0.95, color: '#b47be7' },
]
const clientHoldings: Record<string, typeof holdings> = {
  melissa: holdings,
  jason: [
    { name: 'Vanguard FTSE All-World ETF', class: 'Equity', value: 120000, currency: 'USD', risk: 5, fee: 0.22, color: '#5b65e8' },
    { name: 'iFAST Global Select Asia Growth', class: 'Equity', value: 59000, currency: 'USD', risk: 6, fee: 0.82, color: '#ef9f56' },
    { name: 'Nikko AM Shenton Income Fund', class: 'Fixed income', value: 42000, currency: 'SGD', risk: 2, fee: 0.65, color: '#27b78b' },
    { name: 'Fullerton Cash Fund', class: 'Cash', value: 25500, currency: 'SGD', risk: 1, fee: 0.20, color: '#a8b4c9' },
  ],
  priya: [
    { name: 'Nikko AM Shenton Income Fund', class: 'Fixed income', value: 174000, currency: 'SGD', risk: 2, fee: 0.65, color: '#27b78b' },
    { name: 'Fullerton Cash Fund', class: 'Cash', value: 98000, currency: 'SGD', risk: 1, fee: 0.20, color: '#a8b4c9' },
    { name: 'LionGlobal Infinity US 500 Stock Index', class: 'Equity', value: 82000, currency: 'USD', risk: 5, fee: 0.48, color: '#5b65e8' },
    { name: 'Schroder ISF Global Sustainable Growth', class: 'Equity', value: 58000, currency: 'EUR', risk: 5, fee: 0.95, color: '#b47be7' },
  ],
}

const insights: Insight[] = [
  { severity: 'High', title: 'Technology exposure is above the moderate-risk range', evidence: 'US 500 and Asia Growth funds together represent 60% of the portfolio, with an estimated 34% technology exposure.', action: 'Discuss trimming the combined equity sleeve and spreading exposure across quality fixed income.' },
  { severity: 'Medium', title: 'USD exposure creates additional currency risk', evidence: 'USD holdings total S$108,000, or 60% of invested assets. This is above the demo threshold of 40%.', action: 'Consider SGD-hedged alternatives for the core allocation and explain currency trade-offs.' },
  { severity: 'Medium', title: 'Emergency liquidity may be insufficient', evidence: 'Emergency cash is recorded as two months of expenses, below the recommended three-to-six month range.', action: 'Confirm monthly commitments and build the cash reserve before increasing long-term risk.' },
  { severity: 'Low', title: 'Portfolio should be reviewed against retirement target', evidence: 'Current assets of S$180,000 are tracking at 31% of the illustrative target for age 42.', action: 'Model monthly contributions and return assumptions with Melissa before making recommendations.' },
]

const proposals = {
  Conservative: { equity: 30, fixed: 45, cash: 25, expected: '4.2%', fee: '0.46%', color: '#27b78b', rationale: 'Prioritises capital stability and liquidity while keeping a measured growth allocation.' },
  Balanced: { equity: 50, fixed: 35, cash: 15, expected: '5.8%', fee: '0.57%', color: '#5b65e8', rationale: 'Balances long-term growth with a meaningful income and liquidity sleeve for Melissa’s horizon.' },
  Growth: { equity: 70, fixed: 20, cash: 10, expected: '7.1%', fee: '0.68%', color: '#ef9f56', rationale: 'Maximises long-term growth potential, with higher volatility and a greater need for review.' },
} as const
type Proposal = (typeof proposals)[keyof typeof proposals]

const money = (n: number) => new Intl.NumberFormat('en-SG', { style: 'currency', currency: 'SGD', maximumFractionDigits: 0 }).format(n)
const pct = (n: number) => `${n}%`

const cleanKey = (value: unknown) => String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
const numberValue = (value: unknown) => {
  if (typeof value === 'number') return value
  const parsed = Number(String(value ?? '').replace(/[$,SGDUSD\s]/gi, ''))
  return Number.isFinite(parsed) ? parsed : 0
}
const findValue = (row: Record<string, unknown>, aliases: string[]) => {
  const entry = Object.entries(row).find(([key]) => aliases.includes(cleanKey(key)))
  return entry?.[1] ?? ''
}
const parseExcelFile = async (file: File): Promise<ImportedPortfolio> => {
  const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' })
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]]
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' })
  const parsed = rows.map(row => ({
    clientName: String(findValue(row, ['clientname', 'client', 'name']) || 'Unnamed client').trim(),
    holding: String(findValue(row, ['holding', 'fundname', 'product', 'security']) || '').trim(),
    assetClass: String(findValue(row, ['assetclass', 'assettype', 'class']) || 'Other').trim(),
    value: numberValue(findValue(row, ['marketvalue', 'value', 'amount', 'portfolio value'])),
    currency: String(findValue(row, ['currency', 'ccy']) || 'SGD').trim().toUpperCase(),
    risk: Math.max(1, Math.min(6, Math.round(numberValue(findValue(row, ['riskrating', 'risk', 'risk score'])) || 3))),
    fee: numberValue(findValue(row, ['fee', 'annualfee', 'expense ratio']))
  })).filter(row => row.holding && row.value > 0)
  if (!parsed.length) throw new Error('No holdings found. Add columns such as Client Name, Holding and Market Value.')
  const totalValue = parsed.reduce((sum, row) => sum + row.value, 0)
  const usdExposure = parsed.filter(row => row.currency === 'USD').reduce((sum, row) => sum + row.value, 0) / totalValue * 100
  const weightedFee = parsed.reduce((sum, row) => sum + row.value * row.fee, 0) / totalValue
  const largest = [...parsed].sort((a, b) => b.value - a.value).slice(0, 2).reduce((sum, row) => sum + row.value, 0) / totalValue * 100
  return { fileName: file.name, holdings: parsed, clients: [...new Set(parsed.map(row => row.clientName))], totalValue, weightedFee, usdExposure, concentration: largest }
}

function App() {
  const [page, setPage] = useState('Dashboard')
  const [clientList, setClientList] = useState<Client[]>(clients)
  const [selectedClient, setSelectedClient] = useState(clients[0])
  const [notice, setNotice] = useState('')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [proposalsReady, setProposalsReady] = useState(false)
  const [proposal, setProposal] = useState<keyof typeof proposals>('Balanced')
  const [approved, setApproved] = useState(false)
  const [summary, setSummary] = useState('')
  const [marketing, setMarketing] = useState(false)
  const [followupAdded, setFollowupAdded] = useState(false)
  const [importedPortfolio, setImportedPortfolio] = useState<ImportedPortfolio | null>(null)

  const nav = [
    { label: 'Dashboard', icon: LayoutDashboard }, { label: 'Portfolio analysis', icon: PieChart },
    { label: 'AI second brain', icon: Sparkles }, { label: 'Proposal builder', icon: FileText }, { label: 'Excel export', icon: FileSpreadsheet }, { label: 'Marketing assistant', icon: Sparkles },
    { label: 'CRM follow-ups', icon: Users }, { label: 'Future integration', icon: Link2 },
  ]
  const go = (next: string) => { setPage(next); setMobileOpen(false); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  const toast = (message: string) => { setNotice(message); window.setTimeout(() => setNotice(''), 3200) }
  const current = proposals[proposal]

  return <div className="app-shell">
    <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
      <div className="brand"><div className="brand-mark"><span></span><span></span><span></span></div><div><strong>iFAST</strong><small>Adviser Workbench</small></div></div>
      <div className="workspace-switch"><div className="mini-avatar">AL</div><div><b>Alex Lee</b><small>Senior Adviser</small></div><ChevronDown size={15}/></div>
      <div className="nav-label">WORKSPACE</div>
      <nav>{nav.map(item => { const Icon = item.icon; return <button key={item.label} className={page === item.label ? 'active' : ''} onClick={() => go(item.label)}><Icon size={18}/><span>{item.label}</span>{item.label === 'CRM follow-ups' && <i>3</i>}</button> })}</nav>
      <div className="sidebar-bottom"><button className="sidebar-link"><Settings2 size={18}/>Settings</button><button className="sidebar-link"><HelpCircle size={18}/>Help centre</button><div className="safe-note"><ShieldCheck size={17}/><span><b>Demo environment</b><small>Synthetic data only</small></span></div></div>
    </aside>
    <main className="main-content">
      <header className="topbar"><button className="mobile-menu" onClick={() => setMobileOpen(!mobileOpen)}><Menu/></button><div className="crumb"><span>Workspace</span><ArrowRight size={14}/><b>{page}</b></div><div className="top-actions"><div className="search"><Search size={16}/><input placeholder="Search clients or actions" /></div><button className="icon-button"><Bell size={18}/><em></em></button><div className="top-avatar">AL</div></div></header>
      <div className="page-wrap">
        {page === 'Dashboard' && <Dashboard go={go} clientList={clientList} setSelectedClient={setSelectedClient} toast={toast} />}
        {page === 'Portfolio analysis' && <Analysis client={selectedClient} clientList={clientList} onSelectClient={setSelectedClient} onAddClient={client => { setClientList(previous => [...previous, client]); setSelectedClient(client) }} go={go} />}
        {page === 'AI second brain' && <SecondBrain client={selectedClient} clientList={clientList} onSelectClient={setSelectedClient} onAddClient={client => { setClientList(previous => [...previous, client]); setSelectedClient(client) }} go={go} toast={toast} />}
        {page === 'Proposal builder' && <ProposalBuilder ready={proposalsReady} setReady={setProposalsReady} proposal={proposal} setProposal={setProposal} approved={approved} setApproved={setApproved} toast={toast} current={current} />}
        {page === 'Excel export' && <ExcelExporter toast={toast} />}
        {page === 'Marketing assistant' && <Marketing generated={marketing} setGenerated={setMarketing} toast={toast} />}
        {page === 'CRM follow-ups' && <CRM summary={summary} setSummary={setSummary} added={followupAdded} setAdded={setFollowupAdded} toast={toast} />}
        {page === 'Future integration' && <Integration />}
      </div>
    </main>
    {notice && <div className="toast"><CheckCircle2 size={18}/>{notice}</div>}
  </div>
}

function PageTitle({ eyebrow, title, desc, action }: { eyebrow: string; title: string; desc: string; action?: React.ReactNode }) { return <div className="page-title"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{desc}</p></div>{action}</div> }
function Dashboard({ go, clientList, setSelectedClient, toast }: { go: (s:string)=>void; clientList: Client[]; setSelectedClient:(c:Client)=>void; toast:(s:string)=>void }) {
  return <><PageTitle eyebrow="Tuesday, 21 May 2024" title="Good morning, Alex" desc="Here’s a clear view of your advisory work today." action={<button className="button primary" onClick={() => go('Portfolio analysis')}><Plus size={17}/>New analysis</button>} />
    <div className="hero-banner"><div><span className="pill mint"><Sparkles size={13}/>Workbench insight</span><h2>Make every client conversation<br/><i>more purposeful.</i></h2><p>Turn portfolio data into a clear, review-ready next step in minutes.</p><button className="text-button" onClick={() => go('Portfolio analysis')}>Open Melissa’s analysis <ArrowRight size={16}/></button></div><div className="hero-art"><div className="art-ring ring-one"></div><div className="art-ring ring-two"></div><div className="art-card"><span>PORTFOLIO HEALTH</span><b>72</b><small>Good foundation</small></div></div></div>
    <div className="metric-grid"><Metric label="Total clients" value="28" foot="4 added this quarter" icon={Users} tone="purple" /><Metric label="Assets represented" value="S$12.4m" foot="↑ 8.2% since Jan" icon={WalletCards} tone="green" /><Metric label="Reviews due" value="6" foot="2 due this week" icon={CalendarDays} tone="orange" /><Metric label="Follow-ups due" value="9" foot="3 overdue" icon={ClipboardCheck} tone="red" /></div>
    <div className="two-col"><section className="card"><div className="section-head"><div><h3>Clients needing attention</h3><p>Priority actions across your book</p></div><button className="link-button" onClick={() => go('CRM follow-ups')}>View all <ArrowRight size={15}/></button></div><div className="client-list">{clientList.map((client) => <button className="client-row" key={client.id} onClick={() => {setSelectedClient(client); go('Portfolio analysis')}}><div className="avatar" style={{background: client.color}}>{client.initials}</div><div className="client-main"><b>{client.name}</b><span>{client.risk} · {money(client.value)}</span></div><div className="client-meta"><span className={client.warning ? 'status amber' : 'status green'}>{client.warning ? 'Review due' : 'On track'}</span><small>{client.review}</small></div><ArrowRight size={16} className="row-arrow"/></button>)}</div></section><section className="card activity-card"><div className="section-head"><div><h3>Recent activity</h3><p>Your latest workspace updates</p></div><button className="more"><MoreHorizontal size={19}/></button></div><div className="activity-list"><ActivityItem icon={Check} tone="green" text="Balanced proposal approved" by="You · Melissa Tan" time="12 min ago"/><ActivityItem icon={FileText} tone="purple" text="Portfolio analysis completed" by="You · Jason Lim" time="1 hr ago"/><ActivityItem icon={MessageCircle} tone="orange" text="Follow-up note added" by="You · Priya Nair" time="Yesterday"/><ActivityItem icon={Sparkles} tone="blue" text="Marketing content generated" by="You" time="Yesterday"/></div></section></div>
    <div className="quick-actions"><span>Quick actions</span><button onClick={() => go('Portfolio analysis')}><PieChart size={18}/>Analyse portfolio<ArrowRight size={15}/></button><button onClick={() => go('Proposal builder')}><FileText size={18}/>Create proposal<ArrowRight size={15}/></button><button onClick={() => go('Marketing assistant')}><Sparkles size={18}/>Generate marketing content<ArrowRight size={15}/></button><button onClick={() => go('CRM follow-ups')}><Users size={18}/>View CRM follow-ups<ArrowRight size={15}/></button></div>
  </>
}
function Metric({ label, value, foot, icon: Icon, tone }: { label:string; value:string; foot:string; icon:React.ElementType; tone:string }) { return <div className="metric card"><div className={`metric-icon ${tone}`}><Icon size={18}/></div><span>{label}</span><strong>{value}</strong><small>{foot}</small></div> }
function ActivityItem({icon:Icon,tone,text,by,time}:{icon:React.ElementType;tone:string;text:string;by:string;time:string}) { return <div className="activity-item"><div className={`activity-icon ${tone}`}><Icon size={15}/></div><div><b>{text}</b><span>{by}</span></div><time>{time}</time></div> }

type AgentMessage = { role: 'user' | 'agent'; text: string; action?: string }
function SecondBrain({ client, clientList, onSelectClient, onAddClient, go, toast }: { client: Client; clientList: Client[]; onSelectClient: (client: Client) => void; onAddClient: (client: Client) => void; go: (page: string) => void; toast: (message: string) => void }) {
  const [command, setCommand] = useState('')
  const [messages, setMessages] = useState<AgentMessage[]>([{ role: 'agent', text: 'I’m ready. Tell me what you want to get done across your client book.', action: 'Try: “Open Melissa Tan’s portfolio analysis”' }])
  const send = (value = command) => {
    const request = value.trim()
    if (!request) return
    const lower = request.toLowerCase()
    const match = clientList.find(item => lower.includes(item.name.toLowerCase()))
    let response = 'I can help with client selection, portfolio analysis, Excel exports, proposals and follow-ups. Try asking me to open a client analysis or export a client workbook.'
    let action = 'No action taken'
    if (match && (lower.includes('open') || lower.includes('show') || lower.includes('analyse') || lower.includes('analyze') || lower.includes('select'))) {
      onSelectClient(match); go('Portfolio analysis'); response = `I found ${match.name} and opened their portfolio analysis. I’ll keep the work focused on this client until you switch.`; action = `Opened ${match.name} analysis`
    } else if (match && (lower.includes('export') || lower.includes('excel') || lower.includes('workbook'))) {
      onSelectClient(match); go('Portfolio analysis'); response = `I selected ${match.name} and opened the client analysis. Use “Export client analysis” to generate the Excel workbook after reviewing the figures.`; action = `Prepared ${match.name} for Excel export`
    } else if (lower.includes('add client') || lower.includes('new client')) {
      const nameMatch = request.match(/(?:add|new) client\s+([a-z][a-z .'-]{2,})/i)
      const name = nameMatch?.[1]?.trim() || 'New client'
      const initials = name.split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase()
      const newClient: Client = { id: `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`, name, initials, age: 40, risk: 'Moderate', value: 0, review: 'New client', warning: true, color: '#e8e7ff', lastMeeting: 'Not recorded', nextFollowUp: 'Not scheduled' }
      onAddClient(newClient); go('Portfolio analysis'); response = `I created ${name} as a new client record with a Moderate risk profile. Add holdings and goals next.`; action = `Created ${name}`
    } else if (lower.includes('follow') || lower.includes('crm')) {
      go('CRM follow-ups'); response = 'I opened the CRM queue so you can review overdue tasks and record the next meeting summary.'; action = 'Opened CRM follow-ups'
    } else if (lower.includes('proposal')) {
      go('Proposal builder'); response = `I opened the proposal builder for ${client.name}. Generate the three options when you’re ready to compare them.`; action = 'Opened proposal builder'
    }
    setMessages(previous => [...previous, { role: 'user', text: request }, { role: 'agent', text: response, action }])
    setCommand('')
    toast(action)
  }
  const examples = ['Open Melissa Tan’s analysis', 'Prepare Jason Lim for Excel export', 'Add client Daniel Wong', 'Show my CRM follow-ups']
  return <><PageTitle eyebrow="Your adviser copilot" title="AI second brain" desc="A focused command centre for the work between client conversations." action={<span className="pill mint"><Sparkles size={14}/>Local demo agent</span>} />
    <div className="agent-hero card"><div className="agent-orb"><Sparkles size={24}/></div><div><h2>Tell me the outcome. I’ll organise the next step.</h2><p>I can help you move from a client request to an analysis, proposal, follow-up or Excel export. You remain in control before anything is shared.</p></div><div className="agent-state"><span></span><b>Ready</b><small>Working locally</small></div></div>
    <div className="agent-layout"><section className="agent-chat card"><div className="section-head"><div><h3>Workbench conversation</h3><p>Ask in plain language</p></div><span className="pill gray"><LockKeyhole size={13}/>No external data</span></div><div className="message-list">{messages.map((message, index) => <div className={`agent-message ${message.role}`} key={`${message.role}-${index}`}><div className="message-avatar">{message.role === 'agent' ? <Sparkles size={14}/> : 'AL'}</div><div><p>{message.text}</p>{message.action && <span className="action-chip"><CheckCircle2 size={12}/>{message.action}</span>}</div></div>)}</div><div className="command-box"><textarea value={command} onChange={event => setCommand(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); send() } }} placeholder="e.g. Open Priya Nair’s analysis and help me prepare for the meeting" /><button className="button primary" onClick={() => send()}><Send size={16}/>Ask agent</button></div><div className="suggested-commands"><span>Suggested</span>{examples.map(example => <button key={example} onClick={() => send(example)}>{example}</button>)}</div></section><aside className="agent-side"><div className="card"><div className="section-head"><div><h3>What I can do</h3><p>Safe, practical actions</p></div><ShieldCheck size={19} className="muted"/></div><div className="capability"><PieChart size={16}/><span><b>Find the right client</b><small>Switch the active analysis context</small></span></div><div className="capability"><FileSpreadsheet size={16}/><span><b>Prepare Excel exports</b><small>Open the selected client’s export flow</small></span></div><div className="capability"><Users size={16}/><span><b>Keep CRM moving</b><small>Open follow-ups and meeting actions</small></span></div><div className="capability"><FileText size={16}/><span><b>Build proposals</b><small>Start a review-ready recommendation</small></span></div></div><div className="card agent-context"><div className="section-head"><div><h3>Current context</h3><p>The client I’m working with</p></div></div><div className="context-client"><div className="avatar" style={{background: client.color}}>{client.initials}</div><div><b>{client.name}</b><span>{client.risk} · {money(client.value)}</span></div></div><button className="outline-button full" onClick={() => go('Portfolio analysis')}>Open current analysis <ArrowRight size={15}/></button></div></aside></div>
  </>
}

function Analysis({ client, clientList, onSelectClient, onAddClient, go }: { client: Client; clientList: Client[]; onSelectClient: (client: Client) => void; onAddClient: (client: Client) => void; go: (s:string)=>void }) {
  const [tab, setTab] = useState('Overview')
  const [showAddClient, setShowAddClient] = useState(false)
  const [newClientName, setNewClientName] = useState('')
  const [newClientAge, setNewClientAge] = useState('')
  const [newClientRisk, setNewClientRisk] = useState('Moderate')
  const clientRows = clientHoldings[client.id] ?? []
  const totalValue = clientRows.reduce((sum, row) => sum + row.value, 0) || client.value
  const denominator = totalValue || 1
  const allocation = [{label:'Equity', value: Math.round(clientRows.filter(row => row.class === 'Equity').reduce((sum, row) => sum + row.value, 0) / denominator * 100), color:'#5b65e8'}, {label:'Fixed income', value: Math.round(clientRows.filter(row => row.class === 'Fixed income').reduce((sum, row) => sum + row.value, 0) / denominator * 100), color:'#27b78b'}, {label:'Cash', value: Math.round(clientRows.filter(row => row.class === 'Cash').reduce((sum, row) => sum + row.value, 0) / denominator * 100), color:'#a8b4c9'}]
  const clientInsights: Insight[] = client.id === 'melissa' ? insights : [
    { severity: 'Medium', title: `${client.name} has ${allocation[0].value}% in equity`, evidence: `Equity holdings represent ${allocation[0].value}% of the current portfolio value.`, action: 'Confirm that the allocation matches the client’s documented risk profile and investment horizon.' },
    { severity: 'Medium', title: 'Currency exposure should be reviewed', evidence: `${Math.round(clientRows.filter(row => row.currency === 'USD').reduce((sum, row) => sum + row.value, 0) / denominator * 100)}% of the portfolio is held in USD-denominated assets.`, action: 'Discuss currency trade-offs and whether SGD-hedged alternatives are appropriate.' },
    { severity: 'Low', title: 'Liquidity information is incomplete', evidence: 'Emergency cash months are not recorded for this client profile.', action: 'Confirm monthly expenses and emergency reserve before increasing long-term investment risk.' },
  ]
  const addClient = () => {
    const name = newClientName.trim()
    const age = Number(newClientAge)
    if (!name || !Number.isFinite(age) || age < 18) return
    const initials = name.split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase()
    const newClient: Client = { id: `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`, name, initials, age, risk: newClientRisk, value: 0, review: 'New client', warning: true, color: '#e8e7ff', lastMeeting: 'Not recorded', nextFollowUp: 'Not scheduled' }
    onAddClient(newClient)
    setNewClientName(''); setNewClientAge(''); setNewClientRisk('Moderate'); setShowAddClient(false); setTab('Overview')
  }
  const exportAnalysis = () => {
    const summary = XLSX.utils.aoa_to_sheet([
      ['iFAST Adviser Workbench — Client portfolio analysis'],
      ['Client', client.name],
      ['Age', client.age],
      ['Risk profile', client.risk],
      ['Retirement age', 60],
      ['Retirement income goal', 'S$4,000 / month'],
      ['Portfolio value', totalValue],
      ['Emergency cash', '2 months'],
      ['Exported', new Date().toLocaleString('en-SG')],
      [],
      ['Metric', 'Value', 'Status'],
      ['Equity allocation (%)', allocation[0].value, 'Review against client risk profile'],
      ['Fixed income allocation (%)', allocation[1].value, 'Review against client risk profile'],
      ['Cash allocation (%)', allocation[2].value, 'Liquidity sleeve'],
      ['Top 2 concentration (%)', Math.round([...clientRows].sort((a, b) => b.value - a.value).slice(0, 2).reduce((sum, row) => sum + row.value, 0) / denominator * 100), 'Review concentration'],
      ['USD exposure (%)', Math.round(clientRows.filter(row => row.currency === 'USD').reduce((sum, row) => sum + row.value, 0) / denominator * 100), 'Review currency exposure'],
      ['Emergency liquidity', '2 months', 'Medium'],
      ['Weighted fee (%)', 0.62, 'Low'],
      [],
      ['Disclaimer', 'Illustrative analysis for adviser review. Not financial advice or a guarantee of outcomes.']
    ])
    const holdingsSheet = XLSX.utils.json_to_sheet(clientRows.map(row => ({ Holding: row.name, 'Asset Class': row.class, 'Market Value': row.value, Currency: row.currency, 'Risk Rating': row.risk, 'Fee (%)': row.fee })))
    const insightsSheet = XLSX.utils.json_to_sheet(clientInsights.map(row => ({ Severity: row.severity, Insight: row.title, Evidence: row.evidence, 'Suggested Adviser Action': row.action })))
    summary['!cols'] = [{ wch: 30 }, { wch: 65 }, { wch: 34 }]
    holdingsSheet['!cols'] = [{ wch: 44 }, { wch: 18 }, { wch: 16 }, { wch: 12 }, { wch: 14 }, { wch: 12 }]
    insightsSheet['!cols'] = [{ wch: 12 }, { wch: 48 }, { wch: 72 }, { wch: 72 }]
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, summary, 'Portfolio Summary')
    XLSX.utils.book_append_sheet(workbook, holdingsSheet, 'Holdings')
    XLSX.utils.book_append_sheet(workbook, insightsSheet, 'Suitability Insights')
    XLSX.writeFile(workbook, `${client.name.replace(/\s+/g, '-')}-portfolio-analysis.xlsx`)
  }
  return <><PageTitle eyebrow="Client portfolio analysis" title={client.name} desc="A complete view of portfolio health, suitability and next best actions." action={<div className="title-actions"><button className="button secondary" onClick={exportAnalysis}><FileSpreadsheet size={16}/>Export client analysis</button><button className="button primary" onClick={() => go('Proposal builder')}><Sparkles size={16}/>Create proposal</button></div>} />
    <div className="client-switcher card"><div className="client-select"><span>Analyse client</span><select value={client.id} onChange={event => { const next = clientList.find(item => item.id === event.target.value); if (next) { onSelectClient(next); setTab('Overview') } }}>{clientList.map(item => <option key={item.id} value={item.id}>{item.name} · {item.risk}</option>)}</select></div><button className="button secondary" onClick={() => setShowAddClient(!showAddClient)}><Plus size={15}/>Add new client</button></div>
    {showAddClient && <div className="card add-client-panel"><div><h3>Add new client</h3><p>Create a client record first, then add portfolio holdings when ready.</p></div><div className="form-row"><label>Client name<input value={newClientName} onChange={event => setNewClientName(event.target.value)} placeholder="e.g. Daniel Wong" /></label><label>Age<input type="number" min="18" value={newClientAge} onChange={event => setNewClientAge(event.target.value)} placeholder="42" /></label></div><div className="form-row"><label>Risk profile<select value={newClientRisk} onChange={event => setNewClientRisk(event.target.value)}><option>Conservative</option><option>Moderate</option><option>Growth</option></select></label><div className="add-client-actions"><button className="button secondary" onClick={() => setShowAddClient(false)}>Cancel</button><button className="button primary" disabled={!newClientName.trim() || !newClientAge} onClick={addClient}><Check size={15}/>Create client</button></div></div></div>}
    <div className="client-profile-bar"><div className="avatar large" style={{background: client.color}}>{client.initials}</div><div><h3>{client.name} <span className="verified"><Check size={12}/></span></h3><p>{client.age} years old · Singapore · Client record</p></div><div className="profile-details"><div><span>Risk profile</span><b>{client.risk}</b></div><div><span>Retirement age</span><b>60</b></div><div><span>Portfolio value</span><b>{money(totalValue)}</b></div><div><span>Goal</span><b>S$4,000 / month</b></div></div><button className="more"><MoreHorizontal size={19}/></button></div>
    <div className="tab-bar">{['Overview', 'Holdings', 'Insights'].map(x => <button className={tab === x ? 'selected' : ''} key={x} onClick={() => setTab(x)}>{x}{x === 'Insights' && <i>4</i>}</button>)}</div>
    {tab !== 'Insights' ? <><div className="analysis-top"><div className="health-card card"><div className="section-head"><div><h3>Portfolio health</h3><p>Based on current holdings and client profile</p></div><span className="status green">Good foundation</span></div><div className="health-body"><div className="score-ring"><div><strong>72</strong><span>out of 100</span></div></div><div className="health-copy"><h4>Well-positioned, with room to improve</h4><p>{client.name} is making solid progress, but concentration and liquidity should be addressed before adding more risk.</p><div className="progress-label"><span>Goal progress</span><b>31%</b></div><div className="progress"><span style={{width:'31%'}}></span></div><small>Target: S$580,000 by age 60 · Illustrative only</small></div></div></div><div className="goal-card card"><div className="section-head"><div><h3>Retirement goal</h3><p>Illustrative planning view</p></div><Target size={20} className="muted"/></div><div className="goal-number">S$4,000 <span>/ month</span></div><p>Target income at age 60</p><div className="goal-stats"><div><span>Current savings</span><b>{money(totalValue)}</b></div><div><span>Monthly contribution</span><b>S$2,000</b></div></div><button className="outline-button">Model goal scenarios <ArrowRight size={15}/></button></div></div>
    <div className="analysis-grid"><section className="card allocation-card"><div className="section-head"><div><h3>Asset allocation</h3><p>Current portfolio mix</p></div><button className="more"><MoreHorizontal size={19}/></button></div><div className="donut-wrap"><div className="donut"><div><b>{money(totalValue)}</b><span>Total value</span></div></div><div className="legend">{allocation.map(a=><div key={a.label}><span style={{background:a.color}}></span><b>{a.label}</b><strong>{pct(a.value)}</strong></div>)}</div></div><div className="allocation-note"><AlertTriangle size={16}/><span>Review allocation against the <b>{client.risk.toLowerCase()}-risk</b> guideline.</span></div></section><section className="card exposure-card"><div className="section-head"><div><h3>Portfolio exposures</h3><p>Key risk indicators</p></div><span className="pill gray">Updated today</span></div><Exposure label="Concentration" value={`${Math.round([...clientRows].sort((a, b) => b.value - a.value).slice(0, 2).reduce((sum, row) => sum + row.value, 0) / denominator * 100)}%`} sub="Top 2 funds" severity="High" fill="78%" /><Exposure label="Currency" value={`${Math.round(clientRows.filter(row => row.currency === 'USD').reduce((sum, row) => sum + row.value, 0) / denominator * 100)}% USD`} sub="of invested assets" severity="Medium" fill="60%" /><Exposure label="Liquidity" value={client.id === 'melissa' ? '2 months' : 'Not recorded'} sub="emergency cash" severity="Medium" fill="34%" /><Exposure label="Weighted fee" value={`${(clientRows.reduce((sum, row) => sum + row.value * row.fee, 0) / denominator).toFixed(2)}%`} sub="annual estimate" severity="Low" fill="42%" /></section></div></> : <Insights insights={clientInsights} />}
    {tab === 'Overview' && <section className="card holdings-preview"><div className="section-head"><div><h3>Current holdings</h3><p>{clientRows.length} positions · {money(totalValue)} total market value</p></div><button className="link-button" onClick={() => setTab('Holdings')}>View all holdings <ArrowRight size={15}/></button></div><HoldingsTable rows={clientRows} compact /></section>}
    {tab === 'Holdings' && <section className="card holdings-preview"><div className="section-head"><div><h3>Current holdings</h3><p>{clientRows.length ? 'Market values are synthetic demo data' : 'No holdings recorded yet'}</p></div></div><HoldingsTable rows={clientRows} /></section>}
  </>
}
function Exposure({label,value,sub,severity,fill}:{label:string;value:string;sub:string;severity:Severity;fill:string}) { return <div className="exposure"><div><b>{label}</b><span>{sub}</span></div><strong>{value}</strong><span className={`status ${severity === 'High' ? 'red' : severity === 'Medium' ? 'amber' : 'green'}`}>{severity}</span><div className="mini-progress"><i className={severity.toLowerCase()} style={{width:fill}}></i></div></div> }
function HoldingsTable({rows=holdings,compact=false}:{rows?:typeof holdings;compact?:boolean}) { return <div className="table-wrap"><table><thead><tr><th>Holding</th><th>Asset class</th><th>Market value</th><th>Currency</th><th>Risk</th><th>Fee</th></tr></thead><tbody>{rows.slice(0, compact ? 4 : 5).map(h=><tr key={h.name}><td><span className="fund-dot" style={{background:h.color}}></span><b>{h.name}</b></td><td>{h.class}</td><td>{money(h.value)}</td><td>{h.currency}</td><td><span className="risk-dots">{[1,2,3,4,5,6].map(i=><i key={i} className={i <= h.risk ? 'on' : ''}></i>)}</span></td><td>{h.fee.toFixed(2)}%</td></tr>)}</tbody></table></div> }
function Insights({ insights: rows = insights }: { insights?: Insight[] }) { return <div className="insights-panel"><div className="insights-intro card"><div className="ai-badge"><Sparkles size={18}/></div><div><h3>AI portfolio insights</h3><p>Readable findings grounded in the selected client’s portfolio data. Review every action with the client before using it.</p></div><span className="pill purple">Demo analysis</span></div><div className="insight-list">{rows.map((insight,i)=><div className="insight-card card" key={insight.title}><div className={`severity-icon ${insight.severity.toLowerCase()}`}>{insight.severity === 'High' ? <AlertTriangle size={18}/> : insight.severity === 'Medium' ? <Bell size={18}/> : <Lightbulb size={18}/>}</div><div className="insight-content"><div className="insight-title"><span className={`status ${insight.severity === 'High' ? 'red' : insight.severity === 'Medium' ? 'amber' : 'green'}`}>{insight.severity} priority</span><small>Insight 0{i+1}</small></div><h3>{insight.title}</h3><div className="insight-columns"><div><span>Evidence from data</span><p>{insight.evidence}</p></div><div><span>Suggested adviser action</span><p>{insight.action}</p></div></div><div className="disclaimer"><LockKeyhole size={13}/>Draft insight for adviser review. Not financial advice or a guarantee of outcomes.</div></div></div>)}</div></div> }

function ProposalBuilder({ready,setReady,proposal,setProposal,approved,setApproved,toast,current}:{ready:boolean;setReady:(b:boolean)=>void;proposal:keyof typeof proposals;setProposal:(p:keyof typeof proposals)=>void;approved:boolean;setApproved:(b:boolean)=>void;toast:(s:string)=>void;current:Proposal}) {
  const canApprove = approved || proposal === 'Balanced'
  return <><PageTitle eyebrow="Proposal builder" title="Create a recommendation" desc="Build a client-ready draft from approved demo products and transparent assumptions." action={<span className="pill gray"><ShieldCheck size={14}/>Adviser approval required</span>} />
    {!ready ? <div className="proposal-empty card"><div className="empty-icon"><Sparkles size={24}/></div><h2>Start with three clear directions</h2><p>Generate conservative, balanced and growth options using Melissa’s portfolio context. You can compare the trade-offs before selecting a draft.</p><button className="button primary" onClick={() => setReady(true)}><Sparkles size={17}/>Generate proposal options</button><small><LockKeyhole size={13}/>Uses synthetic demo data · no trades will be executed</small></div> : <><div className="proposal-options">{(Object.keys(proposals) as (keyof typeof proposals)[]).map(key => {const p=proposals[key]; return <button className={`proposal-option ${proposal === key ? 'selected' : ''}`} key={key} onClick={() => {setProposal(key); setApproved(false)}}><div className="option-top"><span style={{background:p.color}}></span><b>{key}</b>{key === 'Balanced' && <em>Recommended</em>}</div><div className="option-allocation"><i style={{width:`${p.equity}%`,background:'#5b65e8'}}></i><i style={{width:`${p.fixed}%`,background:'#27b78b'}}></i><i style={{width:`${p.cash}%`,background:'#a8b4c9'}}></i></div><div className="option-meta"><span>Illustrative return <b>{p.expected}</b></span><span>Est. fee <b>{p.fee}</b></span></div></button>})}</div><div className="proposal-layout"><section className="proposal-main card"><div className="proposal-header"><div><div className="eyebrow">Draft proposal · 21 May 2024</div><h2>{proposal} portfolio</h2><p>Prepared for Melissa Tan · S$180,000 portfolio</p></div><span className={`status ${approved ? 'green' : 'amber'}`}>{approved ? 'Approved' : 'Draft for review'}</span></div><div className="proposal-stats"><div><span>Equity</span><b>{current.equity}%</b></div><div><span>Fixed income</span><b>{current.fixed}%</b></div><div><span>Cash</span><b>{current.cash}%</b></div><div><span>Est. annual fee</span><b>{current.fee}</b></div></div><div className="allocation-bar"><i style={{width:`${current.equity}%`}}></i><i style={{width:`${current.fixed}%`}}></i><i style={{width:`${current.cash}%`}}></i></div><div className="proposal-section"><h3>Suggested demo products</h3>{[{name:'LionGlobal SGD Enhanced Liquidity',why:'Liquidity sleeve and emergency reserve support',risk:'Low',fee:'0.35%'},{name:'Nikko AM Shenton Income Fund',why:'SGD income diversification and lower volatility',risk:'Low–Medium',fee:'0.65%'},{name:'iFAST Global Select World Balanced',why:'Core global growth matched to moderate horizon',risk:'Medium',fee:'0.72%'}].map(x=><div className="product-row" key={x.name}><div className="product-icon"><BarChart3 size={17}/></div><div><b>{x.name}</b><span>{x.why}</span></div><span className="risk-label">{x.risk}</span><span className="product-fee">{x.fee}</span><button className="more"><MoreHorizontal size={18}/></button></div>)}</div><div className="proposal-section two-notes"><div><h3>Why this direction</h3><p>{current.rationale} It addresses the current concentration and currency exposures while preserving a path toward retirement.</p></div><div><h3>Suitability rationale</h3><p>Designed for a moderate risk profile and 18-year horizon. Client’s risk tolerance, liquidity and information should be reconfirmed before any action.</p></div></div></section><aside className="proposal-side"><div className="card checker"><div className="section-head"><div><h3>Suitability checker</h3><p>5 rules evaluated</p></div><Gauge size={20} className="muted"/></div><CheckRow label="Product risk within tolerance" pass /><CheckRow label="Investment horizon recorded" pass /><CheckRow label="Concentration risk addressed" pass={proposal === 'Balanced'} /><CheckRow label="Emergency fund information" pass={false} critical /><CheckRow label="Currency exposure under 40%" pass={proposal === 'Balanced'} /></div><div className="card risk-box"><div className="section-head"><div><h3>Review before sharing</h3><p>Important assumptions</p></div><AlertTriangle size={19} className="amber-text"/></div><ul><li>Returns are illustrative, not guaranteed.</li><li>Tax, insurance and debt needs are not modelled.</li><li>All products are demo catalogue placeholders.</li></ul><button className="outline-button full" onClick={() => toast('Proposal PDF prepared for download')}><Download size={15}/>Export proposal as PDF</button><button className="outline-button full" onClick={() => toast('Client-friendly explanation copied') }><Copy size={15}/>Copy client explanation</button></div><button className={`button full ${approved ? 'success' : 'primary'}`} disabled={!canApprove} onClick={() => {setApproved(true); toast('Proposal approved and saved to client record')}}>{approved ? <><Check size={17}/>Proposal approved</> : <><CheckCircle2 size={17}/>Approve proposal</>}</button>{!canApprove && <small className="blocked"><AlertTriangle size={13}/>Resolve critical suitability warning to approve.</small>}</aside></div></>}
  </>
}
function CheckRow({label,pass,critical=false}:{label:string;pass:boolean;critical?:boolean}) { return <div className="check-row"><span className={pass ? 'check pass' : 'check fail'}>{pass ? <Check size={13}/> : <X size={13}/>}</span><span>{label}</span>{!pass && critical && <em>Critical</em>}</div> }

function Marketing({generated,setGenerated,toast}:{generated:boolean;setGenerated:(b:boolean)=>void;toast:(s:string)=>void}) { return <><PageTitle eyebrow="Lead assistant" title="Create useful conversations" desc="Generate educational content that earns attention without making promises." action={<span className="pill mint"><Sparkles size={14}/>AI-assisted draft</span>} /><div className="assistant-layout"><section className="card assistant-form"><div className="section-head"><div><h3>Tell us about your audience</h3><p>Keep it specific for a more relevant first draft.</p></div><span className="step">01 / 02</span></div><label>Target audience<input defaultValue="Young professionals building their first investment plan" /></label><div className="form-row"><label>Age range<select defaultValue="25–35"><option>25–35</option><option>36–45</option><option>46–60</option></select></label><label>Communication channel<select defaultValue="LinkedIn"><option>LinkedIn</option><option>WhatsApp</option><option>Email</option></select></label></div><label>Financial concern<textarea defaultValue="I want to invest, but I do not know where to start and worry about market volatility." /></label><div className="form-row"><label>Desired tone<select defaultValue="Warm and educational"><option>Warm and educational</option><option>Clear and concise</option><option>Professional and direct</option></select></label><div></div></div><button className="button primary full" onClick={() => {setGenerated(true);toast('Marketing content generated')}}><Sparkles size={17}/>Generate content</button><small className="form-note"><ShieldCheck size={14}/>Educational language only · no return guarantees</small></section><section className="generated-content">{!generated ? <div className="empty-content card"><Sparkles size={25}/><h3>Your content will appear here</h3><p>Complete the brief and generate a practical, human-sounding set of messages for your next conversation.</p></div> : <><div className="content-tabs"><button className="selected">Social post</button><button>WhatsApp</button><button>Meeting questions</button></div><div className="content-card card"><div className="content-head"><span className="pill purple">LinkedIn draft</span><button className="icon-button" onClick={() => toast('Post copied to clipboard')}><Copy size={16}/></button></div><p>Starting your investing journey can feel overwhelming — especially when every headline sounds urgent.</p><p>A good first step is not chasing the next big idea. It is understanding your goals, time horizon and how much uncertainty you can comfortably live with.</p><p>Build from there, one informed decision at a time. 🌱</p><div className="content-footer"><span><CheckCircle2 size={14}/>Educational · no guarantees</span><span>368 characters</span></div></div><div className="suggestion card"><Lightbulb size={18}/><div><b>Lead qualification summary</b><p>Likely early-stage investor seeking confidence and a simple starting framework. Suggest a discovery call focused on goals, horizon and emergency savings.</p></div></div></>}</section></div></> }

function CRM({summary,setSummary,added,setAdded,toast}:{summary:string;setSummary:(s:string)=>void;added:boolean;setAdded:(b:boolean)=>void;toast:(s:string)=>void}) { return <><PageTitle eyebrow="Client relationship management" title="Follow-ups that keep momentum" desc="A focused view of what needs your attention next." action={<button className="button primary" onClick={() => document.getElementById('meeting-form')?.scrollIntoView({behavior:'smooth'})}><Plus size={17}/>Record meeting</button>} /><div className="crm-stats"><Metric label="Due today" value="3" foot="Needs your attention" icon={CalendarDays} tone="orange"/><Metric label="Overdue" value="2" foot="Follow up today" icon={AlertTriangle} tone="red"/><Metric label="Missing info" value="4" foot="Data to complete" icon={HelpCircle} tone="purple"/></div><div className="card filter-bar"><div className="filter-search"><Search size={16}/><input placeholder="Search client name"/></div><button className="filter-chip active"><Filter size={14}/>All follow-ups</button><button className="filter-chip">Overdue <i>2</i></button><button className="filter-chip">Review due <i>6</i></button><button className="filter-chip">Suitability warning <i>2</i></button></div><section className="card crm-table"><div className="section-head"><div><h3>Follow-up queue</h3><p>Sorted by next action</p></div></div><table><thead><tr><th>Client</th><th>Last meeting</th><th>Next follow-up</th><th>Status</th><th>Suggested action</th><th></th></tr></thead><tbody>{clients.map(c=><tr key={c.id}><td><div className="table-client"><span className="avatar small" style={{background:c.color}}>{c.initials}</span><b>{c.name}</b></div></td><td>{c.lastMeeting}</td><td>{c.nextFollowUp}</td><td><span className={`status ${c.warning ? 'amber':'green'}`}>{c.warning ? 'Review due':'On track'}</span></td><td>{c.warning ? 'Review suitability flags':'Share progress update'}</td><td><button className="more"><MoreHorizontal size={18}/></button></td></tr>)}</tbody></table></section><section className="card meeting-form" id="meeting-form"><div className="section-head"><div><h3>Meeting summary</h3><p>Capture the conversation and turn it into clear actions.</p></div><span className="pill gray"><Zap size={13}/>Auto-extract enabled</span></div><div className="form-row"><label>Client<select defaultValue="Melissa Tan"><option>Melissa Tan</option><option>Jason Lim</option><option>Priya Nair</option></select></label><label>Next meeting date<input type="date" defaultValue="2024-05-28" /></label></div><label>Meeting notes<textarea value={summary} onChange={e=>setSummary(e.target.value)} placeholder="e.g. Melissa is concerned about market volatility and wants to understand the effect of USD exposure..." /></label><button className="button primary" onClick={() => {setAdded(true);toast('Meeting summary extracted and follow-up added')}}><Sparkles size={17}/>Extract actions</button>{added && <div className="extracted"><div><CheckCircle2 size={18}/><b>Summary extracted</b></div><div className="extracted-grid"><span><b>Client concern</b>Worried about market volatility and USD exposure.</span><span><b>Decision</b>Review Balanced proposal after liquidity discussion.</span><span><b>Adviser action</b>Share proposal and confirm emergency cash amount.</span><span><b>Client action</b>Confirm monthly expenses before next meeting.</span></div></div>}</section></> }

function ExcelExporter({ toast }: { toast: (message: string) => void }) {
  const exportExcel = () => {
    const totalValue = holdings.reduce((sum, row) => sum + row.value, 0)
    const weightedFee = holdings.reduce((sum, row) => sum + row.value * row.fee, 0) / totalValue
    const usdExposure = holdings.filter(row => row.currency === 'USD').reduce((sum, row) => sum + row.value, 0) / totalValue * 100
    const concentration = [...holdings].sort((a, b) => b.value - a.value).slice(0, 2).reduce((sum, row) => sum + row.value, 0) / totalValue * 100
    const summary = XLSX.utils.aoa_to_sheet([
      ['iFAST Adviser Workbench — Portfolio export'],
      ['Client', 'Melissa Tan'],
      ['Risk profile', 'Moderate'],
      ['Exported', new Date().toLocaleString('en-SG')],
      [],
      ['Metric', 'Value'],
      ['Portfolio value', totalValue],
      ['Weighted fee (%)', Number(weightedFee.toFixed(2))],
      ['USD exposure (%)', Number(usdExposure.toFixed(2))],
      ['Top 2 concentration (%)', Number(concentration.toFixed(2))],
      [],
      ['Note', 'Synthetic/demo export. Review figures and suitability before client use.']
    ])
    const rows = holdings.map(row => ({ Client: 'Melissa Tan', Holding: row.name, 'Asset Class': row.class, 'Market Value': row.value, Currency: row.currency, 'Risk Rating': row.risk, 'Fee (%)': row.fee }))
    const holdingSheet = XLSX.utils.json_to_sheet(rows)
    summary['!cols'] = [{ wch: 30 }, { wch: 72 }]
    holdingSheet['!cols'] = [{ wch: 18 }, { wch: 42 }, { wch: 18 }, { wch: 16 }, { wch: 12 }, { wch: 14 }, { wch: 12 }]
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, summary, 'Portfolio Summary')
    XLSX.utils.book_append_sheet(workbook, holdingSheet, 'Holdings')
    XLSX.writeFile(workbook, 'Melissa-Tan-portfolio.xlsx')
    toast('Excel workbook downloaded')
  }
  const totalValue = holdings.reduce((sum, row) => sum + row.value, 0)
  const weightedFee = holdings.reduce((sum, row) => sum + row.value * row.fee, 0) / totalValue
  const usdExposure = holdings.filter(row => row.currency === 'USD').reduce((sum, row) => sum + row.value, 0) / totalValue * 100
  const concentration = [...holdings].sort((a, b) => b.value - a.value).slice(0, 2).reduce((sum, row) => sum + row.value, 0) / totalValue * 100
  return <><PageTitle eyebrow="Portfolio export" title="Export to Excel" desc="Create a structured workbook for Melissa Tan’s current portfolio." action={<button className="button primary" onClick={exportExcel}><FileSpreadsheet size={17}/>Export Excel workbook</button>} />
    <div className="excel-note"><FileSpreadsheet size={18}/><span><b>Ready to export.</b> The workbook will contain a portfolio summary and a detailed holdings sheet.</span></div>
    <div className="metric-grid"><Metric label="Portfolio value" value={money(totalValue)} foot="Current demo portfolio" icon={WalletCards} tone="green"/><Metric label="Weighted fee" value={`${weightedFee.toFixed(2)}%`} foot="Value-weighted estimate" icon={Gauge} tone="purple"/><Metric label="USD exposure" value={`${usdExposure.toFixed(0)}%`} foot="Of invested assets" icon={BarChart3} tone="orange"/><Metric label="Concentration" value={`${concentration.toFixed(0)}%`} foot="Top 2 holdings" icon={AlertTriangle} tone="red"/></div>
    <section className="card holdings-preview"><div className="section-head"><div><h3>Workbook preview</h3><p>Melissa Tan · Moderate risk profile · Synthetic demo data</p></div><button className="button secondary" onClick={exportExcel}><Download size={15}/>Download .xlsx</button></div><HoldingsTable /></section>
    <div className="export-notes"><div className="card"><CheckCircle2 size={18}/><div><b>Portfolio Summary</b><p>Client profile, key metrics, export date and review disclaimer.</p></div></div><div className="card"><CheckCircle2 size={18}/><div><b>Holdings</b><p>Fund name, asset class, market value, currency, risk rating and fee.</p></div></div><div className="card"><LockKeyhole size={18}/><div><b>Safe demo action</b><p>Creates a workbook only. It does not execute trades or sync externally.</p></div></div></div>
  </>
}

function ExcelPortfolio({ imported, setImported, go, toast }: { imported: ImportedPortfolio | null; setImported: (value: ImportedPortfolio | null) => void; go: (page: string) => void; toast: (message: string) => void }) {
  const [isDragging, setIsDragging] = useState(false)
  const [error, setError] = useState('')
  const handleFile = async (file?: File) => {
    if (!file) return
    setError('')
    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) { setError('Please choose an Excel workbook (.xlsx, .xls) or CSV file.'); return }
    try { const result = await parseExcelFile(file); setImported(result); toast(`${result.holdings.length} holdings imported from ${file.name}`) }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to read this workbook.') }
  }
  const exportCsv = () => {
    if (!imported) return
    const worksheet = XLSX.utils.json_to_sheet(imported.holdings.map(row => ({ 'Client Name': row.clientName, Holding: row.holding, 'Asset Class': row.assetClass, 'Market Value': row.value, Currency: row.currency, 'Risk Rating': row.risk, Fee: row.fee })))
    const csv = XLSX.utils.sheet_to_csv(worksheet)
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `${imported.fileName.replace(/\.[^.]+$/, '')}-analysis.csv`; anchor.click(); URL.revokeObjectURL(url)
    toast('Analysis CSV downloaded')
  }
  const exportExcel = () => {
    if (!imported) return
    const summary = [
      ['iFAST Adviser Workbench — Portfolio export'],
      ['Source file', imported.fileName],
      ['Exported', new Date().toLocaleString('en-SG')],
      [],
      ['Metric', 'Value'],
      ['Portfolio value', imported.totalValue],
      ['Weighted fee (%)', Number(imported.weightedFee.toFixed(2))],
      ['USD exposure (%)', Number(imported.usdExposure.toFixed(2))],
      ['Top 2 concentration (%)', Number(imported.concentration.toFixed(2))],
      ['Clients detected', imported.clients.length],
      [],
      ['Note', 'Synthetic/demo export. Review figures and suitability before client use.']
    ]
    const holdingsSheet = XLSX.utils.json_to_sheet(imported.holdings.map(row => ({ 'Client Name': row.clientName, Holding: row.holding, 'Asset Class': row.assetClass, 'Market Value': row.value, Currency: row.currency, 'Risk Rating': row.risk, 'Fee (%)': row.fee })))
    const summarySheet = XLSX.utils.aoa_to_sheet(summary)
    summarySheet['!cols'] = [{ wch: 30 }, { wch: 72 }]
    holdingsSheet['!cols'] = [{ wch: 20 }, { wch: 42 }, { wch: 18 }, { wch: 16 }, { wch: 12 }, { wch: 14 }, { wch: 12 }]
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, summarySheet, 'Portfolio Summary')
    XLSX.utils.book_append_sheet(workbook, holdingsSheet, 'Holdings')
    XLSX.writeFile(workbook, `${imported.fileName.replace(/\.[^.]+$/, '')}-managed.xlsx`)
    toast('Excel workbook downloaded')
  }
  return <><PageTitle eyebrow="Portfolio data manager" title="Manage an Excel portfolio" desc="Import a workbook locally, inspect the data and use the metrics in your adviser workflow." action={<span className="pill mint"><ShieldCheck size={14}/>Private browser import</span>} />
    <div className="excel-note"><FileSpreadsheet size={18}/><span><b>Your workbook stays on this device.</b> The demo parses Excel in your browser and does not upload client data to a server.</span></div>
    {!imported ? <div className={`upload-card card ${isDragging ? 'dragging' : ''}`} onDragOver={e => {e.preventDefault(); setIsDragging(true)}} onDragLeave={() => setIsDragging(false)} onDrop={e => {e.preventDefault(); setIsDragging(false); void handleFile(e.dataTransfer.files[0])}}><div className="upload-icon"><FileSpreadsheet size={26}/></div><h2>Drop your portfolio workbook here</h2><p>Upload a single `.xlsx`, `.xls` or `.csv` file. We’ll read the first worksheet and map common portfolio column names.</p><label className="button primary upload-button"><input type="file" accept=".xlsx,.xls,.csv" onChange={e => void handleFile(e.target.files?.[0])}/><Download size={16}/>Choose Excel file</label><div className="accepted"><span>Expected columns</span><b>Client Name</b><b>Holding</b><b>Market Value</b><b>Currency</b><b>Risk Rating</b><b>Fee</b></div>{error && <div className="upload-error"><AlertTriangle size={15}/>{error}</div>}</div> : <><div className="imported-header card"><div className="file-badge"><FileSpreadsheet size={20}/></div><div><h3>{imported.fileName}</h3><p>{imported.holdings.length} holdings · {imported.clients.length} client{imported.clients.length === 1 ? '' : 's'} detected · imported locally</p></div><div className="imported-actions"><label className="button secondary upload-button"><input type="file" accept=".xlsx,.xls,.csv" onChange={e => void handleFile(e.target.files?.[0])}/><Download size={15}/>Replace file</label><button className="button primary" onClick={exportExcel}><FileSpreadsheet size={15}/>Export Excel</button><button className="button secondary" onClick={exportCsv}><Download size={15}/>Export CSV</button><button className="more" onClick={() => setImported(null)} title="Clear import"><X size={18}/></button></div></div><div className="metric-grid"><Metric label="Portfolio value" value={money(imported.totalValue)} foot="Imported market value" icon={WalletCards} tone="green"/><Metric label="Weighted fee" value={`${imported.weightedFee.toFixed(2)}%`} foot="Value-weighted estimate" icon={Gauge} tone="purple"/><Metric label="USD exposure" value={`${imported.usdExposure.toFixed(0)}%`} foot="Of imported holdings" icon={BarChart3} tone="orange"/><Metric label="Concentration" value={`${imported.concentration.toFixed(0)}%`} foot="Top 2 holdings" icon={AlertTriangle} tone="red"/></div><div className="excel-grid"><section className="card"><div className="section-head"><div><h3>Imported holdings</h3><p>Review the mapped rows before using them in a proposal.</p></div><span className="pill gray">Read-only preview</span></div><div className="table-wrap"><table><thead><tr><th>Client</th><th>Holding</th><th>Asset class</th><th>Market value</th><th>Currency</th><th>Risk</th><th>Fee</th></tr></thead><tbody>{imported.holdings.map((row, index) => <tr key={`${row.holding}-${index}`}><td>{row.clientName}</td><td><b>{row.holding}</b></td><td>{row.assetClass}</td><td>{money(row.value)}</td><td>{row.currency}</td><td>{row.risk}/6</td><td>{row.fee.toFixed(2)}%</td></tr>)}</tbody></table></div></section><aside className="card import-next"><div className="section-head"><div><h3>Next steps</h3><p>Use the imported data safely</p></div><Sparkles size={19} className="muted"/></div><div className="next-step"><span>01</span><div><b>Check mapped rows</b><p>Confirm names, currencies and values match your source workbook.</p></div></div><div className="next-step"><span>02</span><div><b>Export a review copy</b><p>Download a workbook with summary and holdings tabs.</p></div></div><button className="button primary full" onClick={exportExcel}><FileSpreadsheet size={16}/>Export Excel workbook</button><small className="form-note"><LockKeyhole size={13}/>No trades or external sync are performed.</small></aside></div></>}
  </>
}

function Integration() { const cards=[['Client profiles','Identity, goals and risk profile','Ready for mapping'],['Portfolio holdings','Positions, balances and currencies','Mock connector'],['Product catalogue','Approved products and fees','Mock connector'],['Fund factsheets','Documents and disclosures','Future phase'],['Research reports','House view and market context','Future phase'],['CRM records','Meetings and follow-up tasks','Mock connector']]; return <><PageTitle eyebrow="Prototype roadmap" title="Future iFAST integration" desc="A clear path from this standalone demo to a connected adviser workflow." action={<span className="pill gray"><Link2 size={14}/>Prototype placeholders</span>} /><div className="integration-hero card"><div className="integration-icon"><Link2 size={24}/></div><div><h2>Designed to connect, not claim connection.</h2><p>This workbench currently runs on synthetic local data. These cards show where future authenticated integrations could bring trusted iFAST data into the adviser workflow.</p></div><span className="status amber">Not connected</span></div><div className="integration-grid">{cards.map(([title,desc,state])=><div className="integration-card card" key={title}><div className="integration-card-top"><div className="integration-mini"><Link2 size={17}/></div><span className={`status ${state === 'Ready for mapping' ? 'green' : state === 'Mock connector' ? 'purple-status' : 'gray'}`}>{state}</span></div><h3>{title}</h3><p>{desc}</p><button className="link-button">View data contract <ArrowRight size={15}/></button></div>)}</div><div className="card principles"><div><LockKeyhole size={19}/><b>Integration principles</b></div><span>Consent-first access</span><span>Read-only by default</span><span>Audit every action</span><span>Never execute trades from this prototype</span></div></> }

createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>)
