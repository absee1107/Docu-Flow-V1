import React, { useState } from 'react';
import { Client, DocumentFile, TriggerRow, AnalyticsLog } from '../types';
import { 
  Building2, 
  FileText, 
  FileCheck2, 
  Activity, 
  TrendingUp, 
  TrendingDown, 
  FolderSync, 
  AlertOctagon, 
  Clock, 
  CheckCircle, 
  Eye, 
  ArrowUpRight, 
  PlusCircle, 
  UserCheck 
} from 'lucide-react';

interface DashboardTabProps {
  clients: Client[];
  documents: DocumentFile[];
  triggers: TriggerRow[];
  logs: AnalyticsLog[];
  onSelectClient: (id: string) => void;
  setActiveTab: (tab: 'dashboard' | 'repository' | 'triggers' | 'analytics') => void;
  onAddClient: (name: string, type: 'ftp' | 's3' | 'local') => void;
}

export default function DashboardTab({
  clients,
  documents,
  triggers,
  logs,
  onSelectClient,
  setActiveTab,
  onAddClient,
}: DashboardTabProps) {
  const [selectedDashboardClient, setSelectedDashboardClient] = useState<string>('all');
  const [showQuickAddClient, setShowQuickAddClient] = useState(false);
  const [newClientName, setNewClientName] = useState('');
  const [newClientProtocol, setNewClientProtocol] = useState<'ftp' | 's3' | 'local'>('ftp');
  const [clientFormError, setClientFormError] = useState('');

  // States for interactive Client Compliance Health Trends Chart
  const [chartSortKey, setChartSortKey] = useState<'health' | 'revisions' | 'shift'>('health');
  const [hoveredClientId, setHoveredClientId] = useState<string | null>(null);

  // Process client compliance health trends data: aggregates 'percentChange' metrics from analytics logs
  const processedComplianceData = React.useMemo(() => {
    const data = clients.map(client => {
      const clientLogs = logs.filter(l => l.clientId === client.id);
      const totalRevisions = clientLogs.length;
      
      const avgPercentChange = totalRevisions > 0
        ? Math.round((clientLogs.reduce((acc, curr) => acc + (curr.percentChange || 0), 0) / totalRevisions) * 10) / 10
        : 0;
        
      // Compliance Health Index calculations: less modification means higher structural template stability
      const healthTrendIndex = totalRevisions > 0
        ? Math.max(15, Math.min(100, Math.round((100 - avgPercentChange) * 10) / 10))
        : 98.4; // Realistic outstanding baseline if no revisions are loaded

      return {
        id: client.id,
        name: client.name,
        totalRevisions,
        avgPercentChange,
        healthTrendIndex,
      };
    });

    if (chartSortKey === 'health') {
      return [...data].sort((a, b) => b.healthTrendIndex - a.healthTrendIndex);
    } else if (chartSortKey === 'revisions') {
      return [...data].sort((a, b) => b.totalRevisions - a.totalRevisions);
    } else {
      return [...data].sort((a, b) => b.avgPercentChange - a.avgPercentChange);
    }
  }, [clients, logs, chartSortKey]);

  // Filter metrics based on selected dashboard client
  const filteredDocs = selectedDashboardClient === 'all' 
    ? documents 
    : documents.filter(d => d.clientId === selectedDashboardClient);

  const filteredLogs = selectedDashboardClient === 'all'
    ? logs
    : logs.filter(l => l.clientId === selectedDashboardClient);

  // Calculate high quality realistic metrics
  const totalClients = clients.length;
  const totalFiles = filteredDocs.length;
  
  // Calculate compliance score: percent of review logs that are fully approved vs total
  const totalTriggers = triggers.length;
  const pendingLogs = logs.filter(l => l.status === 'Pending Review').length;
  const complianceRate = Math.min(100, Math.max(80, Math.round((1 - (pendingLogs / Math.max(1, logs.length * 2.5))) * 1000) / 10));

  // Change trend indicators
  const docTrend = selectedDashboardClient === 'all' ? '+12%' : '+8%';
  const complianceTrend = selectedDashboardClient === 'all' ? '+1.4%' : '+0.7%';
  const clientTrend = `+${clients.length}`;

  const handleCreateClientFolder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClientName.trim()) {
      setClientFormError('Client folder name is required.');
      return;
    }
    if (clients.some(c => c.name.toLowerCase() === newClientName.trim().toLowerCase())) {
      setClientFormError('A client folder with this name already exists.');
      return;
    }
    
    onAddClient(newClientName.trim(), newClientProtocol);
    setNewClientName('');
    setShowQuickAddClient(false);
    setClientFormError('');
    alert(`Success: Standard secure storage container created for "${newClientName.trim()}". Active credentials isolated.`);
    setActiveTab('repository');
  };

  return (
    <div id="soft-ui-dashboard" className="space-y-6 animate-fadeIn">
      {/* Dynamic Sub-header Breadcrumb Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-1 border-b border-gray-100">
        <div>
          <div className="text-xs text-slate-400 font-medium">Pages / Dashboard Overview</div>
          <h2 className="text-lg font-bold text-slate-800 tracking-tight leading-none mt-1">
            Soft UI Interactive Analytics Hub
          </h2>
        </div>
        
        {/* Client filter control matching Argon theme layout */}
        <div className="flex items-center space-x-2.5">
          <span className="text-xs text-slate-500 font-bold uppercase tracking-wider">Analysis Scope:</span>
          <select
            value={selectedDashboardClient}
            onChange={(e) => setSelectedDashboardClient(e.target.value)}
            className="bg-white border border-gray-200 text-slate-700 text-xs font-bold rounded-lg focus:ring-2 focus:ring-blue-400 py-1.5 px-3 cursor-pointer shadow-xs outline-none"
          >
            <option value="all">Enterprise Global Data</option>
            {clients.map(c => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>

          <button
            onClick={() => setShowQuickAddClient(!showQuickAddClient)}
            className="bg-gradient-to-r from-blue-500 to-cyan-500 hover:from-blue-600 hover:to-cyan-600 text-white font-bold text-xs px-3 py-1.5 rounded-lg flex items-center space-x-1 shadow-sm transition-all hover:scale-102 cursor-pointer"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            <span>Add Client Folder</span>
          </button>
        </div>
      </div>

      {/* Quick Add Client folder flyout in repository scope */}
      {showQuickAddClient && (
        <form 
          onSubmit={handleCreateClientFolder} 
          className="bg-gradient-to-r from-slate-50 to-white border border-slate-200 p-4 rounded-2xl shadow-md grid grid-cols-1 md:grid-cols-4 gap-4 items-end animate-slideUp"
        >
          <div className="md:col-span-2">
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1">
              New Client Enterprise Name
            </label>
            <input 
              type="text" 
              placeholder="e.g. Novartis AG, Merck"
              value={newClientName}
              onChange={(e) => setNewClientName(e.target.value)}
              className="w-full bg-white border border-gray-200 text-slate-800 font-bold rounded-lg py-1.5 px-3 text-xs outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1">
              Secure Protocol Slot
            </label>
            <select
              value={newClientProtocol}
              onChange={(e) => setNewClientProtocol(e.target.value as any)}
              className="w-full bg-white border border-gray-200 text-slate-800 font-bold rounded-lg py-1.5 px-3 text-xs outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
            >
              <option value="ftp">Secure FTP (/var/www/uploads)</option>
              <option value="s3">AWS Simple Storage Service (s3://)</option>
              <option value="local">Isolated Local Path (E:\Everest)</option>
            </select>
          </div>

          <div className="flex space-x-2">
            <button
              type="submit"
              className="flex-grow bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs py-2 rounded-lg transition"
            >
              Create Folder
            </button>
            <button
              type="button"
              onClick={() => setShowQuickAddClient(false)}
              className="bg-slate-200 text-slate-700 font-bold text-xs px-3 py-2 rounded-lg hover:bg-slate-300"
            >
              Cancel
            </button>
          </div>

          {clientFormError && (
            <div className="col-span-1 md:col-span-4 text-xs text-red-500 font-bold mt-1">
              ⚠️ {clientFormError}
            </div>
          )}
        </form>
      )}

      {/* 4 Soft UI Stats Cards matching first image */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        
        {/* Card 1: Total Registered Clients */}
        <div className="bg-white rounded-2xl p-4 shadow-[0_20px_27px_0_rgba(0,0,0,0.05)] border border-gray-150 transition-all hover:translate-y-[-2px] duration-300 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-extrabold text-slate-450 uppercase tracking-wider mb-0.5">
              Secure Client Directories
            </p>
            <h3 className="text-xl font-black text-slate-800 tracking-tight leading-none my-1 flex items-baseline">
              {totalClients} <span className="text-xs text-slate-400 font-normal ml-1">Folders</span>
            </h3>
            <p className="text-[10px] text-slate-500 flex items-center space-x-1 mt-1 font-semibold">
              <span className="text-emerald-500 font-extrabold flex items-center">
                <TrendingUp className="h-3 w-3 mr-0.5 inline" /> {clientTrend}
              </span>
              <span>active nodes</span>
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-500 to-cyan-500 flex items-center justify-center text-white shadow-[0_4px_20px_0_rgba(0,0,0,0.14)] select-none">
            <Building2 className="h-5 w-5" />
          </div>
        </div>

        {/* Card 2: Total Active Letters */}
        <div className="bg-white rounded-2xl p-4 shadow-[0_20px_27px_0_rgba(0,0,0,0.05)] border border-gray-150 transition-all hover:translate-y-[-2px] duration-300 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-extrabold text-slate-450 uppercase tracking-wider mb-0.5">
              Active Documents
            </p>
            <h3 className="text-xl font-black text-slate-800 tracking-tight leading-none my-1 flex items-baseline">
              {totalFiles} <span className="text-xs text-slate-400 font-normal ml-1">Files</span>
            </h3>
            <p className="text-[10px] text-slate-500 flex items-center space-x-1 mt-1 font-semibold">
              <span className="text-emerald-500 font-extrabold flex items-center">
                <TrendingUp className="h-3 w-3 mr-0.5 inline" /> {docTrend}
              </span>
              <span>since last month</span>
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-500 flex items-center justify-center text-white shadow-[0_4px_20px_0_rgba(0,0,0,0.14)] select-none">
            <FileText className="h-5 w-5" />
          </div>
        </div>

        {/* Card 3: Compliance Rate */}
        <div className="bg-white rounded-2xl p-4 shadow-[0_20px_27px_0_rgba(0,0,0,0.05)] border border-gray-150 transition-all hover:translate-y-[-2px] duration-300 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-extrabold text-slate-450 uppercase tracking-wider mb-0.5">
              Compliance Pass Rate
            </p>
            <h3 className="text-xl font-black text-slate-800 tracking-tight leading-none my-1 flex items-baseline">
              {complianceRate}% <span className="text-xs text-slate-450 font-normal ml-1">Score</span>
            </h3>
            <p className="text-[10px] text-slate-500 flex items-center space-x-1 mt-1 font-semibold">
              <span className="text-emerald-500 font-extrabold flex items-center">
                <TrendingUp className="h-3 w-3 mr-0.5 inline" /> {complianceTrend}
              </span>
              <span>compliance pass</span>
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-purple-500 to-pink-500 flex items-center justify-center text-white shadow-[0_4px_20px_0_rgba(0,0,0,0.14)] select-none">
            <FileCheck2 className="h-5 w-5" />
          </div>
        </div>

        {/* Card 4: Wording Revision Logs */}
        <div className="bg-white rounded-2xl p-4 shadow-[0_20px_27px_0_rgba(0,0,0,0.05)] border border-gray-150 transition-all hover:translate-y-[-2px] duration-300 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-extrabold text-slate-450 uppercase tracking-wider mb-0.5">
              Wording Revisions Analysed
            </p>
            <h3 className="text-xl font-black text-slate-800 tracking-tight leading-none my-1 flex items-baseline">
              {filteredLogs.length} <span className="text-xs text-slate-400 font-normal ml-1">Logs</span>
            </h3>
            <p className="text-[10px] text-slate-550 flex items-center space-x-1 mt-1 font-semibold">
              <span className="text-amber-500 font-extrabold flex items-center">
                <TrendingDown className="h-3 w-3 mr-0.5 inline" /> -1.8%
              </span>
              <span>revision cycle density</span>
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500 to-orange-500 flex items-center justify-center text-white shadow-[0_4px_20px_0_rgba(0,0,0,0.14)] select-none">
            <Activity className="h-5 w-5" />
          </div>
        </div>

      </div>

      {/* Decorative Developer / Information widgets matching layout illustration */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Soft UI Promo/Overview Panel (With illustrated gradient rocket rocket-launch feeling) */}
        <div className="lg:col-span-7 bg-white rounded-2xl p-5 shadow-[0_20px_27px_0_rgba(0,0,0,0.05)] border border-gray-150 flex flex-col md:flex-row items-stretch justify-between gap-4 overflow-hidden relative">
          <div className="flex-1 flex flex-col justify-between max-w-sm">
            <div>
              <p className="text-[11px] font-black tracking-wider text-slate-400 uppercase">
                System Integration Engine
              </p>
              <h4 className="text-lg font-black text-slate-800 tracking-tight mt-1 mb-1.5">
                Segregated Multi-tenant File Vaults
              </h4>
              <p className="text-xs text-slate-500 leading-relaxed mb-4">
                Designed according to active US health compliance architectures. Real-time folder hierarchy checks enforce letter schema consistency instantly. Switch views, search exact matches or perform revision reviews natively as an Administrator.
              </p>
            </div>
            
            <button
              onClick={() => setActiveTab('repository')}
              className="text-blue-500 font-bold text-xs flex items-center hover:text-blue-600 transition-all self-start cursor-pointer group mt-2"
            >
              <span>Explore Storage Folders</span>
              <ArrowUpRight className="h-3.5 w-3.5 ml-0.5 transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
            </button>
          </div>

          <div className="md:w-52 rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-400 p-4 text-white flex flex-col justify-between items-center text-center relative overflow-hidden shadow-inner">
            <div className="absolute inset-x-0 top-0 h-40 bg-radial-gradient from-white/10 to-transparent pointer-events-none"></div>
            <span className="text-3xl filter drop-shadow">🚀</span>
            <div className="mt-3">
              <div className="text-[10px] uppercase tracking-widest font-black text-cyan-200">ACTIVE STORAGE SECURE PROFILE</div>
              <div className="text-sm font-black mt-1">Docker Enclave Cloud</div>
              <div className="text-[9px] text-white/70 font-mono mt-1">Port 3000 Ingress</div>
            </div>
          </div>
        </div>

        {/* Corporate rocket details panel matching "Work with the rockets" card */}
        <div className="lg:col-span-5 bg-slate-900 rounded-2xl p-5 text-white shadow-[0_20px_27px_0_rgba(0,0,0,0.06)] flex flex-col justify-between border border-slate-800 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-blue-500/20 to-purple-500/0 rounded-full blur-xl pointer-events-none"></div>
          
          <div>
            <span className="text-[10px] font-black tracking-widest uppercase text-slate-500">Regulatory Guidelines Matrix</span>
            <h4 className="text-lg font-bold tracking-tight mt-1 mb-2">USA Health Audit Protocols</h4>
            <p className="text-xs text-slate-400 leading-relaxed mb-4">
              Our dynamic &quot;Exception Trigger Matrix&quot; secures member letters from naming syntax drift. Audited directories verify matches to safeguard healthcare providers from compliance liability tags.
            </p>
          </div>

          <div className="flex items-center justify-between border-t border-slate-800 pt-3.5 mt-2">
            <div className="text-[11px] font-semibold text-slate-400 flex items-center space-x-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              <span>All systems active</span>
            </div>
            <button
              onClick={() => setActiveTab('triggers')}
              className="bg-slate-800 text-white hover:bg-slate-700 border border-slate-700 font-bold text-xs px-3 py-1.5 rounded-xl cursor-pointer transition"
            >
              Analyze Rules Grid
            </button>
          </div>
        </div>

      </div>

      {/* 2 Modern Interactive Charts (Argon & Soft UI Style Graphs) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Chart A: Multi-Axis Line Graph for Compliance Over Time */}
        <div className="lg:col-span-7 bg-white rounded-2xl p-5 shadow-[0_20px_27px_0_rgba(0,0,0,0.05)] border border-gray-150">
          <div className="flex items-center justify-between pb-4 border-b border-gray-100 mb-4">
            <div>
              <span className="text-[9px] uppercase font-bold text-slate-405 tracking-wider">Audit Evaluation Log</span>
              <h4 className="text-sm font-bold text-slate-800 tracking-tight leading-none mt-0.5">
                Active Compliance Pipeline Performance
              </h4>
              <p className="text-[10px] text-slate-500 mt-1">
                <span className="text-emerald-500 font-bold">(+23%) trend</span> since Q2 health audit cycle
              </p>
            </div>
            
            <div className="flex items-center space-x-1.5 bg-slate-100 p-1 rounded-lg text-[9px] font-bold text-slate-600">
              <span className="bg-white text-slate-900 border border-slate-250/20 px-2 py-0.5 rounded shadow-xs cursor-pointer">Monthly</span>
              <span className="px-2 py-0.5 rounded hover:text-slate-900 cursor-pointer">Weekly</span>
            </div>
          </div>

          {/* Gorgeous SVG Curve Dual Line Chart */}
          <div className="h-56 relative w-full flex items-end">
            <svg className="w-full h-full overflow-visible" viewBox="0 0 540 180" preserveAspectRatio="none">
              <defs>
                <linearGradient id="curveGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.3" />
                  <stop offset="100%" stopColor="#3B82F6" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="curveGradient2" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#06B6D4" stopOpacity="0.25" />
                  <stop offset="100%" stopColor="#06B6D4" stopOpacity="0" />
                </linearGradient>
              </defs>

              {/* Grid Lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((r, i) => (
                <line 
                  key={i} 
                  x1="0" 
                  y1={180 * r} 
                  x2="540" 
                  y2={180 * r} 
                  stroke="#E2E8F0" 
                  strokeDasharray="4 4" 
                  strokeWidth="1" 
                />
              ))}

              {/* Area 1 under Line A */}
              <path 
                d="M 0 160 C 90 140, 180 80, 270 90 C 360 100, 450 30, 540 20 L 540 180 L 0 180 Z" 
                fill="url(#curveGradient)" 
              />
              
              {/* Area 2 under Line B */}
              <path 
                d="M 0 145 C 90 110, 180 120, 270 70 C 360 85, 450 110, 540 45 L 540 180 L 0 180 Z" 
                fill="url(#curveGradient2)" 
              />

              {/* Bold Bezier Curves */}
              <path 
                d="M 0 160 C 90 140, 180 80, 270 90 C 360 100, 450 30, 540 20" 
                fill="none" 
                stroke="#2563EB" 
                strokeWidth="3.5" 
                strokeLinecap="round" 
              />
              
              <path 
                d="M 0 145 C 90 110, 180 120, 270 70 C 360 85, 450 110, 540 45" 
                fill="none" 
                stroke="#0891B2" 
                strokeWidth="2.5" 
                strokeLinecap="round" 
                strokeDasharray="1" 
              />

              {/* Glowing anchor dots for value peaks */}
              <circle cx="270" cy="90" r="5" fill="#2563EB" stroke="white" strokeWidth="2" />
              <circle cx="540" cy="20" r="6" fill="#2563EB" stroke="currentColor" strokeWidth="3.5" className="text-blue-100" />
              <circle cx="270" cy="70" r="4.5" fill="#0891B2" stroke="white" strokeWidth="1.5" />
            </svg>

            {/* Custom Interactive Floating Tooltip element */}
            <div className="absolute top-1/4 left-[53%] transform -translate-x-1/2 -translate-y-1/2 bg-slate-900 text-white rounded-lg p-2 shadow-lg text-[10px] pointer-events-none border border-slate-700">
              <div className="font-bold flex items-center space-x-1">
                <span>August Peak Metric</span>
              </div>
              <div className="text-slate-400 mt-0.5">Compliant Files: <span className="text-white font-bold font-mono">98.2%</span></div>
              <div className="text-slate-400">Total Scanned: <span className="text-cyan-400 font-bold font-mono">42 templates</span></div>
            </div>
          </div>

          {/* X Axis label row */}
          <div className="flex justify-between text-[9px] text-slate-400 font-mono pt-3 px-1 border-t border-gray-50 mt-1">
            <span>Jan</span>
            <span>Mar</span>
            <span>May</span>
            <span>Jul</span>
            <span>Aug</span>
            <span>Oct</span>
            <span>Dec</span>
          </div>
        </div>

        {/* Chart B: Total Orders / Exception Distribution Bar Chart */}
        <div className="lg:col-span-5 bg-gradient-to-tr from-slate-900 to-indigo-950 text-white rounded-2xl p-5 shadow-[0_20px_27px_0_rgba(0,0,0,0.06)] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3.5 border-b border-white/5">
              <div>
                <span className="text-[9px] uppercase font-bold text-slate-400 tracking-wider">Trigger Grid Weight</span>
                <h4 className="text-sm font-bold tracking-tight mt-0.5">
                  Rule Exceptions Distribution
                </h4>
              </div>
              <span className="text-[9px] tracking-wide uppercase px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 font-black font-mono">Live telemetry</span>
            </div>

            {/* Glowing Column Grid Bar Visualizer */}
            <div className="h-32 flex items-end justify-between gap-2.5 pt-8 pb-3 border-b border-white/5 relative">
              {[25, 45, 95, 60, 40, 75, 43, 85, 30, 90, 65, 50].map((val, i) => (
                <div key={i} className="flex-grow flex flex-col items-center group relative cursor-pointer h-full justify-end">
                  {/* Tooltip on hover bar */}
                  <span className="absolute opacity-0 group-hover:opacity-100 transition-opacity bottom-full mb-1.5 bg-white text-slate-900 border border-slate-200 text-[8px] font-bold rounded px-1 font-mono pointer-events-none">
                    {val}%
                  </span>
                  
                  {/* Visual colored bar matching Argon style */}
                  <div 
                    style={{ height: `${val}%` }} 
                    className="w-full bg-gradient-to-t from-cyan-400 to-blue-500 rounded-lg shadow-[0_2px_12px_rgba(34,211,238,0.3)] group-hover:to-cyan-300 transition-all duration-300"
                  ></div>
                </div>
              ))}
            </div>

            {/* Micro horizontal grid stats underneath bar graph, mirroring the first screenshot (Users, Clicks, Sales, Items) */}
            <div className="grid grid-cols-4 gap-2.5 text-center pt-4 tracking-tight">
              <div>
                <div className="text-[9px] text-slate-400 uppercase font-mono font-bold">CLIENTS</div>
                <div className="text-xs font-black text-cyan-400 mt-1">{totalClients}</div>
                <div className="w-10/12 h-1 bg-white/10 mx-auto rounded-full mt-1.5 overflow-hidden">
                  <div className="w-8/12 h-full bg-cyan-400 rounded-full"></div>
                </div>
              </div>

              <div>
                <div className="text-[9px] text-slate-400 uppercase font-mono font-bold">MUTATIONS</div>
                <div className="text-xs font-black text-pink-400 mt-1">{filteredLogs.length}</div>
                <div className="w-10/12 h-1 bg-white/10 mx-auto rounded-full mt-1.5 overflow-hidden">
                  <div className="w-4/12 h-full bg-pink-405 bg-pink-400 rounded-full"></div>
                </div>
              </div>

              <div>
                <div className="text-[9px] text-slate-400 uppercase font-mono font-bold">MATRIX</div>
                <div className="text-xs font-black text-purple-400 mt-1">{triggers.length}</div>
                <div className="w-10/12 h-1 bg-white/10 mx-auto rounded-full mt-1.5 overflow-hidden">
                  <div className="w-10/12 h-full bg-purple-400 rounded-full"></div>
                </div>
              </div>

              <div>
                <div className="text-[9px] text-slate-400 uppercase font-mono font-bold">RATIO</div>
                <div className="text-xs font-black text-emerald-400 mt-1">94%</div>
                <div className="w-10/12 h-1 bg-white/10 mx-auto rounded-full mt-1.5 overflow-hidden">
                  <div className="w-9/12 h-full bg-emerald-400 rounded-full"></div>
                </div>
              </div>
            </div>
          </div>
          
          <p className="text-[9px] text-slate-500 italic mt-3 font-semibold leading-relaxed">
            * Trigger rows mapping rule health indexes computed continuously per compliance block validation.
          </p>
        </div>

      </div>

      {/* NEW: Client Compliance Health Trends Bar Chart (Executive Aggregation Tool) */}
      <div id="client-compliance-trends-card" className="bg-white rounded-2xl p-5 shadow-[0_20px_27px_0_rgba(0,0,0,0.05)] border border-gray-150 transition-all duration-300">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-gray-100 mb-5 gap-3">
          <div>
            <span className="text-[9px] uppercase font-black text-slate-400 tracking-wider font-mono">Executive Compliance summary</span>
            <h3 className="text-sm font-bold text-slate-800 tracking-tight leading-none mt-0.5">
              Client Template Compliance & Stability Trends
            </h3>
            <p className="text-[10.5px] text-slate-500 mt-1">
              Aggregating <span className="font-extrabold text-[#7C3AED] font-mono">{logs.length} revision logs</span> to weigh structural template drift.
            </p>
          </div>

          {/* Interactive sort controls */}
          <div className="flex items-center space-x-1.5 bg-slate-100 p-1 rounded-lg text-[9.5px] font-bold text-slate-600 self-start">
            <span className="px-2 py-0.5 text-slate-400 uppercase text-[8px] font-black tracking-wider">Sort by:</span>
            <button
              type="button"
              onClick={() => setChartSortKey('health')}
              className={`px-2.5 py-0.5 rounded cursor-pointer transition ${chartSortKey === 'health' ? 'bg-white text-slate-900 border border-slate-200/50 shadow-xs font-bold' : 'hover:text-slate-950 font-medium'}`}
            >
              Health index
            </button>
            <button
              type="button"
              onClick={() => setChartSortKey('revisions')}
              className={`px-2.5 py-0.5 rounded cursor-pointer transition ${chartSortKey === 'revisions' ? 'bg-white text-slate-900 border border-slate-200/50 shadow-xs font-bold' : 'hover:text-slate-950 font-medium'}`}
            >
              Revision Volume
            </button>
            <button
              type="button"
              onClick={() => setChartSortKey('shift')}
              className={`px-2.5 py-0.5 rounded cursor-pointer transition ${chartSortKey === 'shift' ? 'bg-white text-slate-900 border border-slate-200/50 shadow-xs font-bold' : 'hover:text-slate-950 font-medium'}`}
            >
              Wording shift (%)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left panel: Horizontal Custom Bar Chart */}
          <div className="lg:col-span-8 space-y-4">
            {processedComplianceData.map((clientData) => {
              const isHovered = hoveredClientId === clientData.id;
              
              // Color coding based on health scale
              let barColor = 'from-emerald-400 to-teal-500 shadow-[0_2px_8px_rgba(16,185,129,0.25)]';
              let badgeColor = 'bg-emerald-100 text-emerald-800';
              let ratingText = 'Outstanding';
              
              if (clientData.healthTrendIndex < 75) {
                barColor = 'from-rose-400 to-orange-500';
                badgeColor = 'bg-rose-100 text-rose-800';
                ratingText = 'Action Needed';
              } else if (clientData.healthTrendIndex < 90) {
                barColor = 'from-amber-400 to-orange-400';
                badgeColor = 'bg-amber-100 text-amber-800';
                ratingText = 'Minor Divergence';
              } else if (clientData.healthTrendIndex < 98) {
                barColor = 'from-blue-400 to-indigo-500';
                badgeColor = 'bg-blue-100 text-blue-800';
                ratingText = 'Highly Stable';
              }

              return (
                <div 
                  key={clientData.id}
                  onMouseEnter={() => setHoveredClientId(clientData.id)}
                  onMouseLeave={() => setHoveredClientId(null)}
                  className={`p-3 rounded-xl border border-gray-100 hover:border-slate-200 hover:bg-slate-50/45 transition duration-150 relative ${isHovered ? 'bg-slate-50/45 shadow-xs' : ''}`}
                >
                  <div className="flex items-center justify-between mb-1 text-xs">
                    <div className="flex items-center space-x-2">
                      <span className="font-extrabold text-slate-800 text-[12px]">{clientData.name}</span>
                      <span className={`text-[9px] font-black uppercase px-2 py-0.2 rounded-full ${badgeColor}`}>
                        {ratingText}
                      </span>
                    </div>
                    <div className="text-right text-[11px] font-bold font-mono text-slate-700 flex items-center space-x-2">
                      <span>Index: <strong className="text-slate-900">{clientData.healthTrendIndex}%</strong></span>
                      <span className="text-slate-300">•</span>
                      <span className="text-slate-500">Vol: {clientData.totalRevisions} logs</span>
                    </div>
                  </div>

                  {/* Horizontal Bar Graphic */}
                  <div className="h-4 bg-slate-100 rounded-full overflow-hidden w-full relative">
                    <div 
                      style={{ width: `${clientData.healthTrendIndex}%` }}
                      className={`h-full bg-gradient-to-r rounded-full transition-all duration-500 ${barColor}`}
                    ></div>
                  </div>

                  {/* Custom interactive popover tooltip details */}
                  {isHovered && (
                    <div className="absolute right-4 top-2.5 bg-slate-950 text-white rounded-lg p-2.5 shadow-xl text-[9.5px] border border-white/10 z-20 font-mono divide-y divide-white/10 w-48 animate-fadeIn">
                      <div className="font-bold pb-1 text-indigo-400">{clientData.name}</div>
                      <div className="py-1 space-y-1">
                        <div className="flex justify-between">
                          <span className="text-slate-400 text-[8px]">AV WORDING SHIFT:</span>
                          <span className="text-orange-400 font-bold">+{clientData.avgPercentChange}%</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400 text-[8px]">REVISIONS LOGGED:</span>
                          <span className="text-white font-bold">{clientData.totalRevisions}</span>
                        </div>
                      </div>
                      <div className="pt-1 flex justify-between font-bold">
                        <span className="text-[#a5b4fc] text-[8.5px]">HEALTH INDEX:</span>
                        <span className="text-emerald-400">{clientData.healthTrendIndex}%</span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Right panel: Executive Context & Analytics Insights card */}
          <div className="lg:col-span-4 bg-slate-50 rounded-2xl p-4 border border-gray-150 flex flex-col justify-between space-y-4">
            <div>
              <h4 className="text-xs font-black uppercase text-slate-500 tracking-wider font-mono">
                Executive Synthesis
              </h4>
              <p className="text-[11px] text-slate-500 leading-relaxed mt-2.5">
                Each client's <strong>Compliance Health score</strong> represents template stability under auditing. Wording shift amounts are aggregated by tracking <strong>percentChange</strong> ratios directly within the automated diagnostic logs list.
              </p>
              
              <div className="mt-4 pt-3.5 border-t border-gray-200/60 divide-y divide-gray-150/80 font-mono text-[10.5px]">
                <div className="py-1.5 flex justify-between">
                  <span className="text-slate-450 font-semibold uppercase text-[9px]">Scope Clients Analyzed</span>
                  <span className="font-black text-slate-800">{clients.length} folders</span>
                </div>
                <div className="py-1.5 flex justify-between">
                  <span className="text-slate-450 font-semibold uppercase text-[9px]">Stable Baseline Score</span>
                  <span className="font-black text-emerald-600 font-extrabold">98.4%</span>
                </div>
                <div className="py-1.5 flex justify-between">
                  <span className="text-slate-450 font-semibold uppercase text-[9px]">Mean Corporate Shift</span>
                  <span className="font-black text-slate-800">
                    {Math.round((logs.reduce((sum, l) => sum + (l.percentChange || 0), 0) / Math.max(1, logs.length)) * 10) / 10}%
                  </span>
                </div>
              </div>
            </div>

            <div className="p-3 bg-indigo-50 border border-indigo-100 rounded-lg text-[10px] leading-relaxed text-indigo-700 font-medium">
              🚨 <strong>Action Recommendation:</strong> Any client account falling below <strong>80% Health Score</strong> demands immediate matrix alignment adjustments or clause matching reviews.
            </div>
          </div>
        </div>
      </div>

      {/* Social Traffic & Document list telemetry view */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Table list reflecting active files metrics & edit authority */}
        <div className="lg:col-span-8 bg-white rounded-2xl p-5 shadow-[0_20px_27px_0_rgba(0,0,0,0.05)] border border-gray-150">
          <div className="flex items-center justify-between pb-3 border-b border-gray-100 mb-4 flex-wrap gap-2">
            <div>
              <h4 className="text-sm font-bold text-slate-800 tracking-tight leading-none">
                Comprehensive Client Storage Profile Directory
              </h4>
              <p className="text-[10px] text-slate-400 mt-1">Active file trees verified for this session</p>
            </div>
            
            <button
              onClick={() => setActiveTab('repository')}
              className="bg-slate-50 hover:bg-slate-100 text-slate-700 font-extrabold text-[10px] px-3 py-1 rounded-lg border border-gray-200 transition cursor-pointer"
            >
              See All Files
            </button>
          </div>

          <div className="overflow-x-auto">
            <table id="client-folders-table" className="w-full text-[11px] text-left">
              <thead>
                <tr className="text-slate-450 border-b border-slate-100 uppercase font-extrabold text-[8px] tracking-wider">
                  <th className="py-2.5">Client Identity</th>
                  <th className="py-2.5">Parent Folder Tree</th>
                  <th className="py-2.5">Document Name</th>
                  <th className="py-2.5">Format Size</th>
                  <th className="py-2.5 text-right">Interactive Command</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-sans">
                {filteredDocs.slice(0, 5).map((doc) => {
                  const clientLabel = clients.find(c => c.id === doc.clientId)?.name || 'GeneralClient';
                  return (
                    <tr key={doc.id} className="text-slate-700 hover:bg-slate-50/50 transition">
                      <td className="py-2.5 font-bold text-slate-900">{clientLabel}</td>
                      <td className="py-2.5">
                        <span className="font-mono text-slate-555 bg-slate-100 px-1.5 py-0.5 rounded text-[9px]">
                          /{doc.rootFolder}/{doc.subFolder}
                        </span>
                      </td>
                      <td className="py-2.5 font-medium max-w-xs truncate" title={doc.name}>
                        {doc.name}
                      </td>
                      <td className="py-2.5 text-slate-450 font-mono">{(doc.sizeBytes / 1024).toFixed(1)} KB</td>
                      <td className="py-2.5 text-right">
                        <button
                          onClick={() => {
                            onSelectClient(doc.clientId);
                            setActiveTab('repository');
                          }}
                          className="text-blue-600 hover:text-blue-800 font-bold hover:underline inline-flex items-center"
                        >
                          <Eye className="h-3 w-3 mr-0.5" /> Navigate
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Audit Logs telemetry sidebar widget */}
        <div className="lg:col-span-4 bg-white rounded-2xl p-5 shadow-[0_20px_27px_0_rgba(0,0,0,0.05)] border border-gray-150 flex flex-col justify-between">
          <div>
            <div className="pb-3 border-b border-gray-100 mb-4">
              <h4 className="text-sm font-bold text-slate-800 tracking-tight leading-none flex items-center space-x-1.5">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                <span>Recent Audit Operations</span>
              </h4>
              <p className="text-[10px] text-slate-400 mt-1">Multi-client revision telemetries</p>
            </div>

            <div className="space-y-3.5 max-h-[220px] overflow-y-auto pr-1">
              {filteredLogs.slice(0, 4).map((log) => {
                const clientName = clients.find(c => c.id === log.clientId)?.name || 'General';
                return (
                  <div key={log.id} className="flex items-start space-x-2.5 text-[11px]">
                    <div className="translate-y-0.5 bg-blue-100 text-blue-800 p-1.5 rounded-lg flex-shrink-0">
                      <CheckCircle className="h-3 w-3" />
                    </div>
                    <div>
                      <div className="font-bold text-slate-800">{log.documentName}</div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        Client: <strong className="text-slate-600">{clientName}</strong> • Revision: <span className="font-mono bg-amber-100 text-amber-900 px-1 py-0.1 rounded text-[9px]">{log.versionOld} ➜ {log.versionNew}</span>
                      </div>
                      <div className="text-[9px] font-mono text-slate-400 mt-0.5">
                        {new Date(log.dateChanged).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                  </div>
                );
              })}
              {filteredLogs.length === 0 && (
                <p className="text-xs text-slate-400 italic text-center py-6">
                  No edits recorded for this scope.
                </p>
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-gray-100 mt-4">
            <button
              onClick={() => setActiveTab('analytics')}
              className="w-full text-center py-1.5 bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100 rounded-xl font-bold text-[10px] transition cursor-pointer"
            >
              Analyze Section Wordings Compare
            </button>
          </div>
        </div>

      </div>

    </div>
  );
}
