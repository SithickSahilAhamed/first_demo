import {Delegations} from './Delegations';
import {duties,dutyFor} from '../auth/projectDuties';
import {element,Fragment,localSignal,derive,observe,stable,reference,authState,themeState} from "../view";

import { routeNavigate } from '../navigation';
import { PageContainer } from '../components/layout/PageContainer';
import { PageHeader } from '../components/common/PageHeader';
import { StatusBadge } from '../components/common/StatusBadge';

import {backendClient} from '../services/api';
import { ThemeSwitcher } from '../components/common/ThemeSwitcher';

import { User, Mail, Phone, ShieldCheck, Clock, Key, LogOut, CheckCircle2, Lock, Briefcase, ArrowRight, Copy, Check, Building, HardHat, Landmark, Pencil, RotateCcw, Sparkles, Search, X, Save, MapPin, Shield, Layers, Palette } from "../icons";
const PERMISSION_DESCRIPTIONS = {
    VIEW_OVERVIEW: { label: 'Operations Command Center', desc: 'Read access to operations metrics & KPIs', category: 'VIEW' },
    MANAGE_USERS: { label: 'User Provisioning & Roles', desc: 'Manage platform accounts & authorization', category: 'MANAGE' },
    MANAGE_PROJECTS: { label: 'Project Portfolio Lifecycle', desc: 'Register initiatives and define corridors', category: 'MANAGE' },
    VIEW_PROJECTS: { label: 'View Project Portfolio', desc: 'Access civil project registries & contracts', category: 'VIEW' },
    VIEW_WORK_ZONES: { label: 'Geographical Work Zones', desc: 'Discover PIN-code mapped sub-zones & bounds', category: 'VIEW' },
    ALLOCATE_WORK: { label: 'Allocate Work Packages', desc: 'Issue work orders & enforce DAG sequences', category: 'MANAGE' },
    VIEW_ASSIGNED_WORK: { label: 'View Work Orders', desc: 'Monitor utility trenching & cable work orders', category: 'VIEW' },
    SUBMIT_EVIDENCE: { label: 'Submit Field Evidence', desc: 'Upload geotagged field photos with EXIF GPS', category: 'MANAGE' },
    REVIEW_EVIDENCE: { label: 'Audit Photo Evidence', desc: 'Inspect optical tamper checks & pHash collision', category: 'APPROVE' },
    APPROVE_QUALITY_REVIEW: { label: 'Authorize Quality Sign-offs', desc: 'Sign off AI computer vision QA & rework orders', category: 'APPROVE' },
    VIEW_MILESTONES: { label: 'View Commercial Milestones', desc: 'Access milestone stages & escrow accounts', category: 'VIEW' },
    AUTHORIZE_PAYMENTS: { label: 'Authorize Milestone Payments', desc: 'Trigger cryptographically verified payouts', category: 'FINANCE' },
    VIEW_AUDIT_TRAIL: { label: 'Compliance Audit Trail', desc: 'Inspect SHA-256 hash-chained immutable ledger', category: 'VIEW' },
    DEFECT_VIEW: { label: 'Inspect Defect Clusters', desc: 'Review computer vision defect recurrence', category: 'VIEW' },
    DEFECT_MANAGE: { label: 'Remediation Management', desc: 'Issue corrective action rework orders', category: 'MANAGE' },
    RISK_VIEW: { label: 'Predictive Risk Models', desc: 'Monitor multi-factor contractor risk indices', category: 'VIEW' },
    RISK_MANAGE: { label: 'Risk Mitigation Policies', desc: 'Configure threshold triggers and SLA alerts', category: 'MANAGE' }
};
export const ProfilePage = () => {
    const { user, permissions, logout, updateUser, switchRole,grants } = authState();
    const { preference, resolvedTheme } = themeState();
    const navigate = routeNavigate();
    // Component state
    const [copiedId, setCopiedId] = localSignal(false);
    const [isEditModalOpen, setIsEditModalOpen] = localSignal(false);
    const [isSubmitting, setIsSubmitting] = localSignal(false);
    // Permission filtering state
    const [permSearch, setPermSearch] = localSignal('');
    const [permCategoryFilter, setPermCategoryFilter] = localSignal('ALL');
    // Toast / notification banner state
    const [notification, setNotification] = localSignal(null);
    // Form state initialized from active user
    const [formName, setFormName] = localSignal(user?.fullName || '');
    const [formEmail, setFormEmail] = localSignal(user?.email || '');
    const [formPhone, setFormPhone] = localSignal(user?.phoneNumber || '');
    const [formDepartment, setFormDepartment] = localSignal(user?.department || '');
    const [formDutyStation, setFormDutyStation] = localSignal(user?.dutyStation || '');
    const [formStatus, setFormStatus] = localSignal(user?.status || 'ACTIVE');
    // Sync form when user changes
    observe(() => {
        if (user) {
            setFormName(user.fullName || '');
            setFormEmail(user.email || '');
            setFormPhone(user.phoneNumber || '');
            setFormDepartment(user.department || '');
            setFormDutyStation(user.dutyStation || '');
            setFormStatus(user.status || 'ACTIVE');
        }
    }, [user]);
    // Auto-dismiss notification after 6 seconds
    observe(() => {
        if (notification) {
            const timer = setTimeout(() => setNotification(null), 6000);
            return () => clearTimeout(timer);
        }
    }, [notification]);
    const handleCopyId = () => {
        if (user?.id) {
            navigator.clipboard.writeText(user.id);
            setCopiedId(true);
            setTimeout(() => setCopiedId(false), 2000);
        }
    };
    // Role-specific operational mandates and navigation shortcuts
    const getRoleConfig = (role) => {
        switch (role) {
            case 'FINANCE_OFFICER':
                return {
                    title: 'Municipal Finance & Commercial Governance Officer',
                    icon: Landmark,
                    accent: 'amber',
                    summary: 'Responsible for fiscal governance of municipal infrastructure contracts, commercial agreement execution, milestone verification, invoice auditing, and simulated payment disbursement authorization.',
                    shortcuts: [
                        { label: 'Milestones & Payments', path: '/milestones' },
                        { label: 'Compliance Audit Trail', path: '/audit-trail' },
                        { label: 'Project Portfolio', path: '/projects' }
                    ]
                };
            case 'PLATFORM_ADMIN':
                return {
                    title: 'Infrastructure Platform Administrator',
                    icon: ShieldCheck,
                    accent: 'navy',
                    summary: 'Responsible for platform-wide infrastructure governance, operator role provisioning, topology configuration, cryptographic audit integrity verification, and system security administration.',
                    shortcuts: [
                        { label: 'Operations Command Center', path: '/overview' },
                        { label: 'Project Portfolio', path: '/projects' },
                        { label: 'Compliance Audit Trail', path: '/audit-trail' },
                        { label: 'Vendor Work Allocation', path: '/work-allocation' }
                    ]
                };
            case 'PROJECT_MANAGER':
                return {
                    title: 'Infrastructure Project Manager',
                    icon: Building,
                    accent: 'teal',
                    summary: 'Responsible for infrastructure project portfolio lifecycle management, contractor qualification, geographic work-zone scheduling, DAG prerequisite conflict resolution, and work order allocations.',
                    shortcuts: [
                        { label: 'Project Portfolio', path: '/projects' },
                        { label: 'Vendor Work Allocation', path: '/work-allocation' },
                        { label: 'Contractor Directory', path: '/vendors' },
                        { label: 'Geographical Work Zones', path: '/work-zones' }
                    ]
                };
            case 'FIELD_ENGINEER':
                return {
                    title: 'Field Engineering & Civil Works Supervisor',
                    icon: HardHat,
                    accent: 'amber',
                    summary: 'Responsible for on-site civil engineering supervision, utility prerequisite verification, physical measurement logging, and structural release clearance sign-offs.',
                    shortcuts: [
                        { label: 'Work Orders Queue', path: '/work-allocation' },
                        { label: 'Quality Review Hub', path: '/quality-inspection' },
                        { label: 'Geographic Work Zones', path: '/work-zones' }
                    ]
                };
            case 'VENDOR':
                return {
                    title: 'Authorized Infrastructure Contractor',
                    icon: HardHat,
                    accent: 'blue',
                    summary: 'Authorized primary contractor responsible for field work execution, photographic evidence capture, milestone progress updates, and payment request submissions.',
                    shortcuts: [
                        { label: 'Photo Evidence Vault', path: '/evidence' },
                        { label: 'Remediation Portal', path: '/my-corrective-actions' },
                        { label: 'Milestones & Payments', path: '/milestones' }
                    ]
                };
            default:
                return {
                    title: 'Authorized Platform Operator',
                    icon: Briefcase,
                    accent: 'teal',
                    summary: 'Authenticated operator with authorized operational privileges for municipal infrastructure development and monitoring.',
                    shortcuts: [
                        { label: 'Operations Command Center', path: '/overview' },
                        { label: 'Compliance Audit Trail', path: '/audit-trail' }
                    ]
                };
        }
    };
    const roleConfig = getRoleConfig(user?.role);
    const RoleIcon = roleConfig.icon;
    // Handle saving edited profile
    const handleSaveProfile = async (e) => {
        e.preventDefault();
        if (!formName.trim() || !formEmail.trim())
            return;
        setIsSubmitting(true);
        try {
            const updatedData = {
                fullName: formName.trim(),
                email: formEmail.trim(),
                phoneNumber: formPhone.trim(),
                department: formDepartment.trim(),
                dutyStation: formDutyStation.trim(),
                
            };
        const saved=await backendClient.patch('/auth/me',updatedData);
        updateUser(saved.data.data);
            // 3. Show confirmation feedback
            setNotification({
                type: 'success',
                title: 'Operator Profile Successfully Updated & Replicated',
                description: `Changes for "${updatedData.fullName}" are now active in Top Navbar, App Sidebar, and recorded into the Centralized Enterprise Audit Trail.`
            });
            setIsEditModalOpen(false);
        }
        catch (err) {
        alert(err.response?.data?.message||err.message);
        }
        finally {
            setIsSubmitting(false);
        }
    };
    // Filter permissions based on search and category
    const filteredPermissions = derive(() => {
        return permissions.filter((perm) => {
            const meta = PERMISSION_DESCRIPTIONS[perm] || { label: perm, desc: '', category: 'VIEW' };
            const matchesSearch = perm.toLowerCase().includes(permSearch.toLowerCase()) ||
                meta.label.toLowerCase().includes(permSearch.toLowerCase()) ||
                meta.desc.toLowerCase().includes(permSearch.toLowerCase());
            const matchesCat = permCategoryFilter === 'ALL' ? true : meta.category === permCategoryFilter;
            return matchesSearch && matchesCat;
        });
    }, [permissions, permSearch, permCategoryFilter]);
    // Fetch 3 most recent audit events for this operator
    const [recentOperatorAuditEvents,setRecent]=localSignal([]);
    observe(()=>{let live=true;backendClient.get('/auth/me/activity').then(r=>{if(live)setRecent(r.data.data)}).catch(()=>setRecent([]));return ()=>{live=false};},[user?.id,notification]);
    return (element(PageContainer, { className: "space-y-6" },
        element(PageHeader, { title: "My profile", subtitle: "Check your role, permissions and display preferences.", badge: element("div", { className: "flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#2563EB]/10 text-[#1D4ED8] border border-[#2563EB]/30 whitespace-nowrap shrink-0" },
                element(ShieldCheck, { className: "w-3.5 h-3.5 text-[#2563EB]" }),
                element("span", null, "Cryptographically Verified Session")), actions: element("div", { className: "flex items-center gap-2 flex-wrap" },
                element("button", { type: "button", onClick: () => setIsEditModalOpen(true), className: "px-3.5 py-2 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg transition-colors flex items-center gap-2 shadow-sm whitespace-nowrap shrink-0", title: "Edit Operator Profile Credentials" },
                    element(Pencil, { className: "w-3.5 h-3.5" }),
                    element("span", null, "Edit Profile Details")),
                element("button", { type: "button", onClick: logout, className: "px-3.5 py-2 text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg transition-colors flex items-center gap-2 shadow-sm whitespace-nowrap shrink-0" },
                    element(LogOut, { className: "w-4 h-4 text-rose-600" }),
                    element("span", null, "Sign Out Session"))) }),
        element("div", { className: "rounded-xl border border-blue-200/90 bg-gradient-to-r from-blue-50/80 via-slate-50 to-indigo-50/50 p-4 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-3" },
            element("div", { className: "flex items-start md:items-center gap-3" },
                element("div", { className: "w-8 h-8 rounded-lg bg-[#2563EB]/15 border border-[#2563EB]/30 flex items-center justify-center text-[#2563EB] shrink-0 mt-0.5 md:mt-0" },
                    element(Sparkles, { className: "w-4 h-4" })),
                element("div", null,
                    element("div", { className: "flex items-center gap-2" },
                        element("span", { className: "text-xs font-bold text-slate-900" }, "Real-Time Platform Replication Active"),
                        element("span", { className: "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-100 text-emerald-800 border border-emerald-300" },
                            element("span", { className: "w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" }),
                            "LIVE SYNC")),
                    element("p", { className: "text-[11px] text-[#556987] mt-0.5" }, "Identity modifications and role switches immediately propagate to Top Navbar, App Sidebar RBAC navigation, and append SHA-256 hash-chained compliance audit records."))),
            element("div", { className: "flex items-center gap-2 flex-wrap shrink-0" },
                element("div", { className: "px-2.5 py-1 rounded-md bg-white border border-slate-200/90 text-[11px] font-medium text-slate-900 flex items-center gap-1.5 shadow-2xs" },
                    element("span", { className: "w-2 h-2 rounded-full bg-blue-500" }),
                    element("span", { className: "text-[10px] uppercase font-semibold text-slate-500" }, "Navbar:"),
                    element("span", { className: "font-bold" }, user?.fullName?.split(' ')[0] || 'Admin')),
                element("div", { className: "px-2.5 py-1 rounded-md bg-white border border-slate-200/90 text-[11px] font-medium text-slate-900 flex items-center gap-1.5 shadow-2xs" },
                    element("span", { className: "w-2 h-2 rounded-full bg-emerald-500" }),
                    element("span", { className: "text-[10px] uppercase font-semibold text-slate-500" }, "Sidebar:"),
                    element("span", { className: "font-bold" }, user?.role || 'FIELD_ENGINEER')),
                element("div", { className: "px-2.5 py-1 rounded-md bg-white border border-slate-200/90 text-[11px] font-medium text-slate-900 flex items-center gap-1.5 shadow-2xs" },
                    element(Shield, { className: "w-3 h-3 text-[#2563EB]" }),
                    element("span", { className: "text-[10px] uppercase font-semibold text-slate-500" }, "Audit:"),
                    element("span", { className: "font-bold text-blue-700" }, "SHA-256")))),
        notification && (element("div", { className: `p-4 rounded-xl border flex items-start justify-between gap-3 shadow-md animate-fadeIn transition-all ${notification.type === 'success'
                ? 'bg-emerald-50/95 border-emerald-300 text-emerald-950'
                : 'bg-blue-50/95 border-blue-300 text-blue-950'}` },
            element("div", { className: "flex items-start gap-3" },
                element(CheckCircle2, { className: `w-5 h-5 mt-0.5 shrink-0 ${notification.type === 'success' ? 'text-emerald-600' : 'text-blue-600'}` }),
                element("div", null,
                    element("p", { className: "text-xs font-bold" }, notification.title),
                    element("p", { className: "text-[11px] opacity-90 mt-0.5 leading-relaxed" }, notification.description))),
            element("button", { type: "button", onClick: () => setNotification(null), className: "p-1 rounded hover:bg-black/5 text-slate-600" },
                element(X, { className: "w-4 h-4" })))),
        grants.length>0&&element('section',{className:'ip-role-card'},
            element('h2',{className:'font-semibold'},'My project responsibilities'),
            grants.map(g=>element('p',{key:g.grantId},g.projectName+' · '+(duties[dutyFor(g,user.role)]?.[0]||g.duty||'Project access'),
                element('br',{}),duties[dutyFor(g,user.role)]?.[1])),
            element('a',{className:'ip-action',href:'/my-tasks'},'Open my tasks')),
        element("div", { className: "grid grid-cols-1 lg:grid-cols-12 gap-6 items-start" },
            element("div", { className: "lg:col-span-5 space-y-6" },
                element("div", { className: "bg-white rounded-xl border border-slate-200/90 p-6 shadow-sm space-y-6 relative overflow-hidden" },
                    element("div", { className: "flex items-start justify-between gap-4 pb-6 border-b border-slate-200/90" },
                        element("div", { className: "flex items-start gap-4" },
                            element("div", { className: "w-16 h-16 rounded-2xl bg-gradient-to-tr from-[#2563EB] to-[#3B82F6] text-white border border-blue-300/40 flex items-center justify-center text-2xl font-black shadow-md shrink-0" }, user?.fullName?.charAt(0) || 'K'),
                            element("div", { className: "min-w-0 flex-1" },
                                element("div", { className: "flex items-center gap-2 flex-wrap" },
                                    element("h2", { className: "text-lg font-bold text-slate-900 truncate" }, user?.fullName || 'Platform User'),
                                    element(StatusBadge, { status: user?.status || 'ACTIVE' })),
                                element("p", { className: "text-xs text-[#718096] truncate mt-0.5" }, user?.email || 'N/A'),
                                element("div", { className: "inline-flex items-center gap-1.5 mt-2 px-2.5 py-0.5 rounded text-[11px] font-bold bg-[#2563EB]/15 text-[#1D4ED8] border border-[#2563EB]/30" },
                                    element(RoleIcon, { className: "w-3.5 h-3.5 text-[#2563EB]" }),
                                    element("span", null, user?.role || 'OPERATOR')))),
                        element("button", { type: "button", onClick: () => setIsEditModalOpen(true), className: "p-1.5 rounded-lg border border-slate-200/90 hover:bg-slate-50 text-slate-600 hover:text-slate-900 transition-colors", title: "Edit Identity Details" },
                            element(Pencil, { className: "w-4 h-4" }))),
                    element("div", { className: "p-3.5 rounded-lg bg-slate-50 border border-slate-200/90 text-xs space-y-2" },
                        element("div", { className: "flex items-center justify-between text-[#718096]" },
                            element("span", { className: "font-semibold uppercase tracking-wider text-[10px]" }, "Department"),
                            element("span", { className: "text-slate-900 font-medium text-right max-w-[240px] truncate" }, user?.department || '')),
                        element("div", { className: "flex items-center justify-between text-[#718096] pt-2 border-t border-slate-200/90/60" },
                            element("span", { className: "font-semibold uppercase tracking-wider text-[10px] flex items-center gap-1" },
                                element(MapPin, { className: "w-3 h-3 text-[#2563EB]" }),
                                element("span", null, "Duty Station")),
                            element("span", { className: "text-slate-900 font-medium text-right max-w-[240px] truncate" }, user?.dutyStation || '')),
                        element("div", { className: "flex items-center justify-between text-[#718096] pt-2 border-t border-slate-200/90/60" },
                            element("span", { className: "font-semibold uppercase tracking-wider text-[10px] flex items-center gap-1" },
                                element(Clock, { className: "w-3 h-3 text-[#2563EB]" }),
                                element("span", null, "Last Active Session")),
                            element("span", { className: "text-slate-900 font-medium" }, user?.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString() : '20/11/2026, 9:36:38 AM'))),
                    element("div", { className: "space-y-3 text-xs" },
                        element("div", { className: "p-3.5 rounded-lg bg-white border border-slate-200/90 space-y-1" },
                            element("div", { className: "flex items-center gap-2 text-[#718096]" },
                                element(Mail, { className: "w-4 h-4 text-[#24445F]" }),
                                element("span", { className: "font-semibold text-[11px] uppercase tracking-wider" }, "Registered Email Address")),
                            element("p", { className: "font-medium text-slate-900 pl-6 break-all" }, user?.email || 'field@infrapulse.gov.in')),
                        element("div", { className: "p-3.5 rounded-lg bg-white border border-slate-200/90 space-y-1" },
                            element("div", { className: "flex items-center gap-2 text-[#718096]" },
                                element(Phone, { className: "w-4 h-4 text-[#24445F]" }),
                                element("span", { className: "font-semibold text-[11px] uppercase tracking-wider" }, "Emergency Contact Phone")),
                            element("p", { className: "font-medium text-slate-900 pl-6" }, user?.phoneNumber || '')),
                        element("div", { className: "p-3.5 rounded-lg bg-white border border-slate-200/90 space-y-1" },
                            element("div", { className: "flex items-center gap-2 text-[#718096]" },
                                element(Key, { className: "w-4 h-4 text-[#24445F]" }),
                                element("span", { className: "font-semibold text-[11px] uppercase tracking-wider" }, "Authentication Protocol")),
                            element("p", { className: "font-medium text-slate-900 pl-6" }, "Stateless JWT + Rotating HttpOnly Cookies")),
                        element("div", { className: "p-3.5 rounded-lg bg-white border border-slate-200/90 space-y-1" },
                            element("div", { className: "flex items-center justify-between text-[#718096]" },
                                element("div", { className: "flex items-center gap-2" },
                                    element(User, { className: "w-4 h-4 text-[#24445F]" }),
                                    element("span", { className: "font-semibold text-[11px] uppercase tracking-wider" }, "Account Identifier")),
                                element("button", { type: "button", onClick: handleCopyId, className: "flex items-center gap-1 text-[10px] text-[#2563EB] hover:text-[#1D4ED8] font-semibold", title: "Copy Account ID" }, copiedId ? (element(Fragment, null,
                                    element(Check, { className: "w-3 h-3 text-emerald-600" }),
                                    element("span", { className: "text-emerald-600" }, "Copied"))) : (element(Fragment, null,
                                    element(Copy, { className: "w-3 h-3" }),
                                    element("span", null, "Copy"))))),
                            element("p", { className: "font-mono text-[11px] text-slate-900 pl-6 truncate select-all" }, user?.id || 'usr-field_engineer')))),
                element(Delegations, {}),
                element("div", { className: "p-4 rounded-xl bg-amber-50/80 border border-amber-200/90 text-amber-950 text-xs flex items-start gap-3 shadow-sm" },
                    element(Lock, { className: "w-4 h-4 shrink-0 text-amber-700 mt-0.5" }),
                    element("div", null,
                        element("p", { className: "font-bold text-amber-900" }, "Security Governance & Compliance Policy"),
                        element("p", { className: "mt-1 text-amber-800 leading-relaxed text-[11px]" }, "Platform operational roles and authorization matrices are governed centrally in accordance with municipal infrastructure management standards. Sign out to use another account.")))),
            element("div", { className: "lg:col-span-7 space-y-6" },
                element("div", { className: "bg-white rounded-xl border border-slate-200/90 p-6 shadow-sm space-y-4" },
                    element("div", { className: "flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/90" },
                        element("div", { className: "flex items-center gap-2.5" },
                            element("div", { className: "w-9 h-9 rounded-lg bg-[#2563EB]/10 border border-[#2563EB]/30 flex items-center justify-center text-[#2563EB]" },
                                element(Palette, { className: "w-5 h-5" })),
                            element("div", null,
                                element("h3", { className: "text-sm font-bold text-slate-900" }, "Appearance & Display Theme"),
                                element("p", { className: "text-xs text-[#718096]" }, "Switch between Light, Dark, or OS System preference (saved automatically for your session)"))),
                        element("span", { className: "px-2.5 py-1 rounded-full text-[10.5px] font-mono font-bold bg-blue-50 text-[#1D4ED8] border border-blue-200" }, preference === 'system'
                            ? `AUTO • ${resolvedTheme.toUpperCase()}`
                            : `PINNED • ${resolvedTheme.toUpperCase()}`)),
                    element(ThemeSwitcher, { variant: "cards" })),
                element("div", { className: "bg-white rounded-xl border border-slate-200/90 p-6 shadow-sm space-y-4" },
                    element("div", { className: "flex items-center gap-3 pb-3 border-b border-slate-200/90" },
                        element("div", { className: "w-9 h-9 rounded-lg bg-[#2563EB]/10 border border-[#2563EB]/30 flex items-center justify-center text-[#2563EB]" },
                            element(RoleIcon, { className: "w-5 h-5" })),
                        element("div", null,
                            element("h3", { className: "text-sm font-bold text-slate-900" }, roleConfig.title),
                            element("p", { className: "text-xs text-[#718096]" }, "Municipal Infrastructure Operational Mandate"))),
                    element("p", { className: "text-xs text-[#202B36] leading-relaxed" }, roleConfig.summary),
                    element("div", { className: "pt-2" },
                        element("p", { className: "text-[10px] font-bold text-[#718096] uppercase tracking-wider mb-2" }, "Primary Authorized Workspaces"),
                        element("div", { className: "flex flex-wrap gap-2" }, roleConfig.shortcuts.map((sc) => (element("button", { key: sc.path, type: "button", onClick: () => navigate(sc.path), className: "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-[#2563EB] text-slate-900 hover:text-white border border-slate-200/90 text-xs font-semibold transition-all group" },
                            element("span", null, sc.label),
                            element(ArrowRight, { className: "w-3.5 h-3.5 text-[#2563EB] group-hover:translate-x-0.5 transition-transform" }))))))),
                element("div", { className: "bg-white rounded-xl border border-slate-200/90 p-6 shadow-sm space-y-4" },
                    element("div", { className: "flex items-center justify-between pb-3 border-b border-slate-200/90" },
                        element("div", { className: "flex items-center gap-2" },
                            element(CheckCircle2, { className: "w-4 h-4 text-[#2563EB]" }),
                            element("h3", { className: "text-sm font-bold text-slate-900 uppercase tracking-wider" }, "Active Assigned Permissions")),
                        element("span", { className: "px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#2563EB]/15 text-[#1D4ED8] border border-[#2563EB]/30" },
                            permissions.length,
                            " Granted")),
                    element("div", { className: "flex flex-col sm:flex-row gap-2 pt-1" },
                        element("div", { className: "relative flex-1" },
                            element(Search, { className: "w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" }),
                            element("input", { type: "text", value: permSearch, onChange: (e) => setPermSearch(e.target.value), placeholder: "Filter permissions (e.g., VIEW, APPROVE, WORK)...", className: "w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200/90 outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15 text-slate-900" }),
                            permSearch && (element("button", { type: "button", onClick: () => setPermSearch(''), className: "absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600" },
                                element(X, { className: "w-3.5 h-3.5" })))),
                        element("div", { className: "flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0" }, ['ALL', 'VIEW', 'MANAGE', 'APPROVE', 'FINANCE'].map((cat) => (element("button", { key: cat, type: "button", onClick: () => setPermCategoryFilter(cat), className: `px-2.5 py-1 text-[10px] font-semibold rounded-md border transition-colors shrink-0 ${permCategoryFilter === cat
                                ? 'bg-[#2563EB] text-white border-[#2563EB]'
                                : 'bg-slate-50 text-slate-600 border-slate-200/90 hover:bg-slate-100'}` }, cat))))),
                    element("div", { className: "grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[380px] overflow-y-auto pr-1" }, filteredPermissions.length > 0 ? (filteredPermissions.map((perm) => {
                        const meta = PERMISSION_DESCRIPTIONS[perm] || { label: perm, desc: 'Authorized operational action', category: 'VIEW' };
                        return (element("div", { key: perm, className: "p-3 rounded-lg border border-slate-200/90 bg-slate-50/60 hover:bg-slate-50 flex items-start gap-2.5 text-xs transition-colors" },
                            element(CheckCircle2, { className: "w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" }),
                            element("div", { className: "min-w-0 flex-1" },
                                element("p", { className: "font-mono text-[11px] font-bold text-slate-900 truncate", title: perm }, perm),
                                element("p", { className: "text-[10px] text-slate-600 font-medium mt-0.5" }, meta.label),
                                element("p", { className: "text-[10px] text-slate-400 mt-0.5 line-clamp-1" }, meta.desc))));
                    })) : (element("div", { className: "col-span-2 text-center py-6 text-slate-500 text-xs bg-slate-50 rounded-lg border border-dashed border-slate-200/90" },
                        "No permissions matching \u201C",
                        permSearch,
                        "\u201D in category ",
                        permCategoryFilter)))),
                element("div", { className: "bg-white rounded-xl border border-slate-200/90 p-6 shadow-sm space-y-4" },
                    element("div", { className: "flex items-center justify-between pb-3 border-b border-slate-200/90" },
                        element("div", { className: "flex items-center gap-2" },
                            element(ShieldCheck, { className: "w-4 h-4 text-[#2563EB]" }),
                            element("h3", { className: "text-sm font-bold text-slate-900 uppercase tracking-wider" }, "Recent Cryptographic Audit Trail")),
                        element("button", { type: "button", onClick: () => navigate('/audit-trail'), className: "text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8] flex items-center gap-1" },
                            element("span", null, "View Full Ledger"),
                            element(ArrowRight, { className: "w-3.5 h-3.5" }))),
                    element("div", { className: "space-y-2" }, recentOperatorAuditEvents.length > 0 ? (recentOperatorAuditEvents.map((evt) => (element("div", { key: evt.id, className: "p-3 rounded-lg bg-slate-50/70 border border-slate-200/90 text-xs flex items-start justify-between gap-3" },
                        element("div", { className: "space-y-0.5 min-w-0" },
                            element("div", { className: "flex items-center gap-2" },
                                element("span", { className: "font-mono text-[10px] font-bold text-blue-800 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200/90" }, evt.eventCode),
                                element("span", { className: "font-semibold text-slate-900 truncate" }, evt.eventType)),
                            element("p", { className: "text-[11px] text-slate-600 line-clamp-1" }, evt.summary),
                            element("p", { className: "text-[10px] text-slate-400 font-mono truncate" },
                                "Hash: ",
                                evt.eventHash ? evt.eventHash.slice(0, 16) : 'N/A',
                                "...")),
                        element("span", { className: "text-[10px] text-slate-400 shrink-0 font-medium" }, new Date(evt.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })))))) : (element("div", { className: "text-center py-4 text-xs text-slate-500" }, "No recent audit activities recorded for this operator.")))))),
        isEditModalOpen && (element("div", { className: "fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/60 backdrop-blur-xs animate-fadeIn" },
            element("div", { className: "bg-white rounded-2xl border border-slate-200/90 shadow-2xl max-w-lg w-full overflow-hidden" },
                element("div", { className: "px-6 py-4 bg-slate-50 border-b border-slate-200/90 flex items-center justify-between" },
                    element("div", { className: "flex items-center gap-2.5" },
                        element("div", { className: "w-8 h-8 rounded-lg bg-[#2563EB]/15 border border-[#2563EB]/30 flex items-center justify-center text-[#2563EB]" },
                            element(Pencil, { className: "w-4 h-4" })),
                        element("div", null,
                            element("h3", { className: "text-sm font-bold text-slate-900" }, "Edit Operator Credentials"),
                            element("p", { className: "text-[11px] text-[#718096]" }, "Modify identity details; changes replicate across platform"))),
                    element("button", { type: "button", onClick: () => setIsEditModalOpen(false), className: "p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100" },
                        element(X, { className: "w-4 h-4" }))),
                element("form", { onSubmit: handleSaveProfile, className: "p-6 space-y-4 text-xs" },
                    element("div", null,
                        element("label", { className: "block font-semibold text-slate-900 mb-1" }, "Full Operator Name *"),
                        element("input", { type: "text", required: true, value: formName, onChange: (e) => setFormName(e.target.value), className: "w-full px-3 py-2 rounded-lg border border-slate-200/90 outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15 text-slate-900", placeholder: "e.g. Kavita Reddy (Field QA)" })),
                    element("div", { className: "grid grid-cols-1 sm:grid-cols-2 gap-4" },
                        element("div", null,
                            element("label", { className: "block font-semibold text-slate-900 mb-1" }, "Registered Email *"),
                            element("input", { type: "email", required: true, value: formEmail, onChange: (e) => setFormEmail(e.target.value), className: "w-full px-3 py-2 rounded-lg border border-slate-200/90 outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15 text-slate-900", placeholder: "e.g. field@infrapulse.gov.in" })),
                        element("div", null,
                            element("label", { className: "block font-semibold text-slate-900 mb-1" }, "Emergency Phone"),
                            element("input", { type: "text", value: formPhone, onChange: (e) => setFormPhone(e.target.value), className: "w-full px-3 py-2 rounded-lg border border-slate-200/90 outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15 text-slate-900", placeholder: "e.g. +91 80 2297 5000" }))),
                    element("div", null,
                        element("label", { className: "block font-semibold text-slate-900 mb-1" }, "Operational Department"),
                        element("input", { type: "text", value: formDepartment, onChange: (e) => setFormDepartment(e.target.value), className: "w-full px-3 py-2 rounded-lg border border-slate-200/90 outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15 text-slate-900", placeholder: "e.g. Infrastructure Operations & Governance" })),
                    element("div", { className: "grid grid-cols-1 sm:grid-cols-2 gap-4" },
                        element("div", null,
                            element("label", { className: "block font-semibold text-slate-900 mb-1" }, "Assigned Duty Station"),
                            element("input", { type: "text", value: formDutyStation, onChange: (e) => setFormDutyStation(e.target.value), className: "w-full px-3 py-2 rounded-lg border border-slate-200/90 outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15 text-slate-900", placeholder: "e.g. Bengaluru Urban Corridor (HQ)" })),
                        element("div", null,
                            element("label", { className: "block font-semibold text-slate-900 mb-1" }, "Operational Status"),
                            element("select", { disabled:true,title:'Account status is managed in User Management',value: formStatus, onChange: (e) => setFormStatus(e.target.value), className: "w-full px-3 py-2 rounded-lg border border-slate-200/90 outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15 text-slate-900 bg-white" },
                                element("option", { value: "ACTIVE" }, "ACTIVE (Operational)"),
                                element("option", { value: "INACTIVE" }, "INACTIVE (Standby)"),
                                element("option", { value: "LOCKED" }, "LOCKED (Restricted)")))),
                    element("div", { className: "p-3 rounded-lg bg-blue-50 border border-blue-200/90 text-blue-900 text-[11px] flex items-start gap-2" },
                        element(ShieldCheck, { className: "w-4 h-4 text-blue-700 shrink-0 mt-0.5" }),
                        element("p", null, "Saving writes to your local storage session and computes a new SHA-256 hash block for the Centralized Compliance Audit Ledger. Top Navbar & Sidebar will reflect changes immediately.")),
                    element("div", { className: "pt-2 flex items-center justify-end gap-2.5" },
                        element("button", { type: "button", onClick: () => setIsEditModalOpen(false), className: "px-4 py-2 rounded-lg border border-slate-200/90 text-slate-700 hover:bg-slate-50 font-semibold" }, "Cancel"),
                        element("button", { type: "submit", disabled: isSubmitting, className: "px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold flex items-center gap-2 shadow-sm disabled:opacity-50" },
                            element(Save, { className: "w-3.5 h-3.5" }),
                            element("span", null, isSubmitting ? 'Saving...' : 'Save & Replicate Identity')))))))));
};
