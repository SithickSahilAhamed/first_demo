import {element,Fragment,localSignal,derive,observe,stable,reference,authState,themeState} from "../view";

import { PageContainer } from '../components/layout/PageContainer';
import { PageHeader } from '../components/common/PageHeader';
import { SearchInput } from '../components/common/SearchInput';
import { StatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';
import { userService } from '../services/userService';
import { UserPlus, ShieldCheck, CheckCircle2, XCircle, Edit3, AlertTriangle, RotateCcw, Users, Phone, Clock, KeyRound, ShieldAlert, Filter, CheckCircle } from "../icons";
export const UserManagementPage = () => {
    const [users, setUsers] = localSignal([]);
    const [loading, setLoading] = localSignal(true);
    const [searchQuery, setSearchQuery] = localSignal('');
    const [roleFilter, setRoleFilter] = localSignal('ALL');
    const [statusFilter, setStatusFilter] = localSignal('ALL');
    // Modals state
    const [addModalOpen, setAddModalOpen] = localSignal(false);
    const [editRoleModalOpen, setEditRoleModalOpen] = localSignal(false);
    const [statusModalOpen, setStatusModalOpen] = localSignal(false);
    const [selectedUser, setSelectedUser] = localSignal(null);
    // Form inputs
    const [newFullName, setNewFullName] = localSignal('');
    const [newEmail, setNewEmail] = localSignal('');
    const [newPassword, setNewPassword] = localSignal('');
    const [newPhone, setNewPhone] = localSignal('');
    const [newRole, setNewRole] = localSignal('PROJECT_MANAGER');
    const [targetRole, setTargetRole] = localSignal('VENDOR');
    const [targetStatus, setTargetStatus] = localSignal('ACTIVE');
    const [actionError, setActionError] = localSignal(null);
    const [submitting, setSubmitting] = localSignal(false);
    const fetchUsers = async () => {
        setLoading(true);
        try {
            const data = await userService.getUsers();
        setUsers(data);
    }catch(err){setUsers([]);setActionError(err.message);}
        finally {
            setLoading(false);
        }
    };
    observe(() => {
        fetchUsers();
    }, []);
    const filteredUsers = derive(() => {
        return users.filter((u) => {
            const matchesSearch = u.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                u.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
                u.role.toLowerCase().includes(searchQuery.toLowerCase());
            const matchesRole = roleFilter === 'ALL' || u.role === roleFilter;
            const matchesStatus = statusFilter === 'ALL' || u.status === statusFilter;
            return matchesSearch && matchesRole && matchesStatus;
        });
    }, [users, searchQuery, roleFilter, statusFilter]);
    // Aggregate metrics
    const metrics = derive(() => {
        const total = users.length;
        const active = users.filter((u) => u.status === 'ACTIVE').length;
        const suspended = users.filter((u) => u.status === 'INACTIVE' || u.status === 'LOCKED').length;
        const uniqueRoles = new Set(users.map((u) => u.role)).size;
        return { total, active, suspended, uniqueRoles };
    }, [users]);
    const handleCreateUser = async (e) => {
        e.preventDefault();
        setActionError(null);
        setSubmitting(true);
        try {
            const created = await userService.createUser({
                fullName: newFullName,
                email: newEmail,
                password: newPassword,
                phoneNumber: newPhone,
                role: newRole,
            });
            setUsers([created, ...users]);
            setAddModalOpen(false);
            setNewFullName('');
            setNewEmail('');
            setNewPassword('');
            setNewPhone('');
        }
        catch (err) {
        setActionError(err.response?.data?.message||err.message);
        }
        finally {
            setSubmitting(false);
        }
    };
    const handleUpdateRole = async (e) => {
        e.preventDefault();
        if (!selectedUser)
            return;
        setActionError(null);
        setSubmitting(true);
        try {
            const updated = await userService.updateUserRole(selectedUser.id, { role: targetRole }, selectedUser.revision);
            setUsers(users.map((u) => (u.id === updated.id ? updated : u)));
            setEditRoleModalOpen(false);
        }
        catch (err) {
        setActionError(err.response?.data?.message||err.message);
        }
        finally {
            setSubmitting(false);
        }
    };
    const handleUpdateStatus = async (e) => {
        e.preventDefault();
        if (!selectedUser)
            return;
        setActionError(null);
        setSubmitting(true);
        try {
            const updated = await userService.updateUserStatus(selectedUser.id, { status: targetStatus }, selectedUser.revision);
            setUsers(users.map((u) => (u.id === updated.id ? updated : u)));
            setStatusModalOpen(false);
        }
        catch (err) {
        setActionError(err.response?.data?.message||err.message);
        }
        finally {
            setSubmitting(false);
        }
    };
    const getRoleBadgeStyle = (role) => {
        switch (role) {
            case 'PLATFORM_ADMIN':
                return 'bg-slate-900 text-blue-300 border-slate-700 shadow-sm';
            case 'PROJECT_MANAGER':
                return 'bg-blue-50 text-blue-700 border-blue-200';
            case 'VENDOR':
                return 'bg-amber-50 text-amber-700 border-amber-200';
            case 'FIELD_ENGINEER':
                return 'bg-purple-50 text-purple-700 border-purple-200';
            case 'FINANCE_OFFICER':
                return 'bg-emerald-50 text-emerald-700 border-emerald-200';
            default:
                return 'bg-slate-50 text-slate-700 border-slate-200';
        }
    };
    const formatRoleLabel = (role) => {
        switch (role) {
            case 'PLATFORM_ADMIN': return 'Platform Admin';
            case 'PROJECT_MANAGER': return 'Project Manager';
            case 'VENDOR': return 'Vendor Partner';
            case 'FIELD_ENGINEER': return 'Field QA Engineer';
            case 'FINANCE_OFFICER': return 'Finance Officer';
            default: return role;
        }
    };
    const getUserInitials = (fullName) => {
        const parts = fullName.trim().split(/\s+/);
        if (parts.length === 1)
            return parts[0].slice(0, 2).toUpperCase();
        return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    };
    const resetFilters = () => {
        setSearchQuery('');
        setRoleFilter('ALL');
        setStatusFilter('ALL');
    };
    const hasActiveFilters = searchQuery !== '' || roleFilter !== 'ALL' || statusFilter !== 'ALL';
    return (element(PageContainer, { className: "space-y-6" },
        element(PageHeader, { title: "User management", subtitle: "Assign roles and review account access.", badge: element("div", { className: "flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-800 border border-blue-200 shadow-xs" },
                element(ShieldCheck, { className: "w-3.5 h-3.5 text-blue-600" }),
                element("span", null, "Admin Authorization Enforced")), actions: element("div", { className: "flex items-center gap-2.5" },
                element("button", { onClick: fetchUsers, className: "px-3.5 py-2 text-xs font-medium bg-white hover:bg-slate-50 border border-surface-border text-ink-primary rounded-lg transition-all shadow-xs flex items-center gap-1.5", title: "Reload user list from database" },
                    element(RotateCcw, { className: `w-3.5 h-3.5 ${loading ? 'animate-spin text-blue-600' : 'text-slate-500'}` }),
                    element("span", null, "Refresh")),
                element("button", { onClick: () => {
                        setActionError(null);
                        setAddModalOpen(true);
                    }, className: "px-4 py-2 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-[0_2px_8px_rgba(37,99,235,0.22)] rounded-lg transition-all shadow-sm flex items-center gap-1.5" },
                    element(UserPlus, { className: "w-4 h-4 text-blue-400" }),
                    element("span", null, "Provision User"))) }),
        element("div", { className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" },
            element("div", { className: "bg-white p-4 rounded-xl border border-surface-border shadow-card hover:shadow-card-hover transition-all" },
                element("div", { className: "flex items-center justify-between" },
                    element("span", { className: "text-xs font-medium text-ink-secondary" }, "Total Operators"),
                    element("div", { className: "p-2 bg-blue-50 text-blue-700 rounded-lg border border-blue-100" },
                        element(Users, { className: "w-4 h-4" }))),
                element("div", { className: "mt-2 flex items-baseline gap-2" },
                    element("span", { className: "text-2xl font-bold tracking-tight text-ink-primary" }, metrics.total),
                    element("span", { className: "text-[11px] font-medium text-emerald-600" }, "Registered Accounts"))),
            element("div", { className: "bg-white p-4 rounded-xl border border-surface-border shadow-card hover:shadow-card-hover transition-all" },
                element("div", { className: "flex items-center justify-between" },
                    element("span", { className: "text-xs font-medium text-ink-secondary" }, "Active Accounts"),
                    element("div", { className: "p-2 bg-emerald-50 text-emerald-700 rounded-lg border border-emerald-100" },
                        element(CheckCircle2, { className: "w-4 h-4" }))),
                element("div", { className: "mt-2 flex items-baseline gap-2" },
                    element("span", { className: "text-2xl font-bold tracking-tight text-emerald-700" }, metrics.active),
                    element("span", { className: "text-[11px] font-medium text-ink-muted" }, "100% Operational"))),
            element("div", { className: "bg-white p-4 rounded-xl border border-surface-border shadow-card hover:shadow-card-hover transition-all" },
                element("div", { className: "flex items-center justify-between" },
                    element("span", { className: "text-xs font-medium text-ink-secondary" }, "Security Holds"),
                    element("div", { className: "p-2 bg-rose-50 text-rose-700 rounded-lg border border-rose-100" },
                        element(ShieldAlert, { className: "w-4 h-4" }))),
                element("div", { className: "mt-2 flex items-baseline gap-2" },
                    element("span", { className: "text-2xl font-bold tracking-tight text-ink-primary" }, metrics.suspended),
                    element("span", { className: "text-[11px] font-medium text-ink-muted" }, metrics.suspended === 0 ? 'Zero Violations' : 'Review Required'))),
            element("div", { className: "bg-white p-4 rounded-xl border border-surface-border shadow-card hover:shadow-card-hover transition-all" },
                element("div", { className: "flex items-center justify-between" },
                    element("span", { className: "text-xs font-medium text-ink-secondary" }, "Authorized Roles"),
                    element("div", { className: "p-2 bg-indigo-50 text-indigo-700 rounded-lg border border-indigo-100" },
                        element(KeyRound, { className: "w-4 h-4" }))),
                element("div", { className: "mt-2 flex items-baseline gap-2" },
                    element("span", { className: "text-2xl font-bold tracking-tight text-indigo-700" }, metrics.uniqueRoles),
                    element("span", { className: "text-[11px] font-medium text-ink-muted" }, "RBAC System Tiers")))),
        element("div", { className: "bg-white p-4 rounded-xl border border-surface-border shadow-card flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3" },
            element("div", { className: "w-full md:w-96" },
                element(SearchInput, { value: searchQuery, onChange: setSearchQuery, placeholder: "Search by name, official email, or role...", className: "w-full" })),
            element("div", { className: "flex flex-wrap items-center gap-2.5" },
                element("div", { className: "flex items-center gap-1.5 text-xs text-ink-secondary bg-slate-50 border border-surface-border rounded-lg px-2.5 py-1" },
                    element(Filter, { className: "w-3.5 h-3.5 text-ink-muted" }),
                    element("span", { className: "font-medium text-ink-primary" }, "Role:"),
                    element("select", { value: roleFilter, onChange: (e) => setRoleFilter(e.target.value), className: "text-xs bg-transparent border-0 text-ink-primary font-medium focus:outline-none cursor-pointer py-1" },
                        element("option", { value: "ALL" }, "All Roles"),
                        element("option", { value: "PLATFORM_ADMIN" }, "Platform Admin"),
                        element("option", { value: "PROJECT_MANAGER" }, "Project Manager"),
                        element("option", { value: "VENDOR" }, "Vendor Partner"),
                        element("option", { value: "FIELD_ENGINEER" }, "Field QA Engineer"),
                        element("option", { value: "FINANCE_OFFICER" }, "Finance Officer"))),
                element("div", { className: "flex items-center gap-1.5 text-xs text-ink-secondary bg-slate-50 border border-surface-border rounded-lg px-2.5 py-1" },
                    element("span", { className: "font-medium text-ink-primary" }, "Status:"),
                    element("select", { value: statusFilter, onChange: (e) => setStatusFilter(e.target.value), className: "text-xs bg-transparent border-0 text-ink-primary font-medium focus:outline-none cursor-pointer py-1" },
                        element("option", { value: "ALL" }, "All Statuses"),
                        element("option", { value: "ACTIVE" }, "Active"),
                        element("option", { value: "INACTIVE" }, "Inactive"),
                        element("option", { value: "LOCKED" }, "Locked"))),
                hasActiveFilters && (element("button", { onClick: resetFilters, className: "px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors border border-rose-200" }, "Reset Filters")))),
        element("div", { className: "bg-white rounded-xl border border-surface-border shadow-card overflow-hidden" },
            element("div", { className: "px-5 py-3.5 bg-slate-50/75 border-b border-surface-border flex items-center justify-between" },
                element("div", { className: "flex items-center gap-2" },
                    element(Users, { className: "w-4 h-4 text-blue-600" }),
                    element("h2", { className: "text-xs font-bold text-ink-primary tracking-wide uppercase" }, "Platform Operator Directory"),
                    element("span", { className: "px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-100 text-blue-800" },
                        filteredUsers.length,
                        " ",
                        filteredUsers.length === 1 ? 'Operator' : 'Operators')),
                element("span", { className: "text-[11px] text-ink-muted hidden sm:inline" }, "Role-Based Access Control (RBAC) Governed")),
            loading ? (element("div", { className: "p-16 text-center text-xs text-ink-secondary flex flex-col items-center justify-center gap-3" },
                element("div", { className: "w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" }),
                element("span", { className: "font-medium" }, "Loading user directory..."))) : filteredUsers.length === 0 ? (element("div", { className: "p-16 text-center space-y-3" },
                element("div", { className: "w-12 h-12 bg-slate-100 rounded-full flex items-center justify-center mx-auto text-ink-muted" },
                    element(Users, { className: "w-6 h-6" })),
                element("div", null,
                    element("p", { className: "text-sm font-semibold text-ink-primary" }, "No users match your filters"),
                    element("p", { className: "text-xs text-ink-secondary mt-1" }, "Try adjusting your search query or reset role and status filters.")),
                hasActiveFilters && (element("button", { onClick: resetFilters, className: "mt-2 px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-ink-primary rounded-lg transition-colors" }, "Clear All Filters")))) : (element("div", { className: "overflow-x-auto" },
                element("table", { className: "w-full text-left border-collapse text-xs table-auto sm:table-fixed" },
                    element("thead", null,
                        element("tr", { className: "bg-slate-100/60 border-b border-surface-border text-ink-secondary text-[11px] font-semibold uppercase tracking-wider" },
                            element("th", { className: "py-3.5 px-5 sm:w-[30%]" }, "Operator / User"),
                            element("th", { className: "py-3.5 px-4 sm:w-[18%]" }, "Contact Phone"),
                            element("th", { className: "py-3.5 px-4 sm:w-[18%]" }, "Assigned Role"),
                            element("th", { className: "py-3.5 px-4 sm:w-[12%]" }, "Account Status"),
                            element("th", { className: "py-3.5 px-4 sm:w-[12%]" }, "Last Activity"),
                            element("th", { className: "py-3.5 px-5 text-right sm:w-[10%]" }, "Actions"))),
                    element("tbody", { className: "divide-y divide-surface-border" }, filteredUsers.map((u) => {
                        const initials = getUserInitials(u.fullName);
                        return (element("tr", { key: u.id, className: "hover:bg-slate-50/80 transition-colors" },
                            element("td", { className: "py-3.5 px-5" },
                                element("div", { className: "flex items-center gap-3" },
                                    element("div", { className: "w-8 h-8 rounded-full bg-navy-900 text-blue-300 font-bold text-xs flex items-center justify-center shrink-0 border border-navy-700 shadow-2xs" }, initials),
                                    element("div", { className: "min-w-0" },
                                        element("div", { className: "font-semibold text-ink-primary text-xs truncate", title: u.fullName }, u.fullName),
                                        element("div", { className: "text-[11px] text-ink-muted truncate", title: u.email }, u.email)))),
                            element("td", { className: "py-3.5 px-4 text-ink-secondary" },
                                element("div", { className: "flex items-center gap-1.5 text-[11px]" },
                                    element(Phone, { className: "w-3 h-3 text-ink-muted shrink-0" }),
                                    element("span", { className: "font-mono" }, u.phoneNumber || '—'))),
                            element("td", { className: "py-3.5 px-4" },
                                element("span", { className: `inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${getRoleBadgeStyle(u.role)}` }, formatRoleLabel(u.role))),
                            element("td", { className: "py-3.5 px-4" },
                                element(StatusBadge, { status: u.status, size: "sm" })),
                            element("td", { className: "py-3.5 px-4 text-ink-muted text-[11px]" },
                                element("div", { className: "flex items-center gap-1 text-[11px]" },
                                    element(Clock, { className: "w-3 h-3 text-ink-muted shrink-0" }),
                                    element("span", null, u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString(undefined, {
                                        year: 'numeric',
                                        month: 'numeric',
                                        day: 'numeric',
                                        hour: '2-digit',
                                        minute: '2-digit'
                                    }) : 'Never'))),
                            element("td", { className: "py-3.5 px-5 text-right whitespace-nowrap" },
                                element("div", { className: "inline-flex items-center justify-end gap-1.5" },
                                    element("button", { onClick: () => {
                                            setSelectedUser(u);
                                            setTargetRole(u.role);
                                            setActionError(null);
                                            setEditRoleModalOpen(true);
                                        }, className: "px-2.5 py-1 text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-ink-primary rounded-md transition-colors inline-flex items-center gap-1 border border-surface-border", title: "Change assigned role" },
                                        element(Edit3, { className: "w-3 h-3 text-ink-secondary" }),
                                        element("span", null, "Role")),
                                    element("button", { onClick: () => {
                                            setSelectedUser(u);
                                            setTargetStatus(u.status);
                                            setActionError(null);
                                            setStatusModalOpen(true);
                                        }, className: `px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors inline-flex items-center gap-1 border ${u.status === 'ACTIVE'
                                            ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200'
                                            : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'}`, title: "Modify operational account status" },
                                        u.status === 'ACTIVE' ? element(XCircle, { className: "w-3 h-3" }) : element(CheckCircle, { className: "w-3 h-3" }),
                                        element("span", null, u.status === 'ACTIVE' ? 'Suspend' : 'Activate'))))));
                    }))))),
            element("div", { className: "px-5 py-3 bg-slate-50/75 border-t border-surface-border flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-ink-secondary" },
                element("div", null,
                    "Showing ",
                    element("span", { className: "font-semibold text-ink-primary" }, filteredUsers.length),
                    " of ",
                    element("span", { className: "font-semibold text-ink-primary" }, users.length),
                    " registered platform operators"),
                element("div", { className: "flex items-center gap-1.5 text-blue-700 font-medium" },
                    element(ShieldCheck, { className: "w-3.5 h-3.5 text-blue-600" }),
                    element("span", null, "Tokens cryptographically signed via HS512 JWT")))),
        element(Modal, { isOpen: addModalOpen, onClose: () => setAddModalOpen(false), title: "Provision Platform User", subtitle: "Create a new infrastructure operator account with assigned operational role." },
            element("form", { onSubmit: handleCreateUser, className: "space-y-4" },
                actionError && (element("div", { className: "p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs flex items-center gap-2" },
                    element(AlertTriangle, { className: "w-4 h-4 shrink-0" }),
                    element("span", null, actionError))),
                element("div", null,
                    element("label", { className: "block text-xs font-medium text-ink-primary mb-1" }, "Full Name"),
                    element("input", { type: "text", value: newFullName, onChange: (e) => setNewFullName(e.target.value), placeholder: "e.g. Ramesh Chandra", required: true, className: "w-full px-3 py-2 text-xs border border-surface-border rounded-lg outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500" })),
                element("div", null,
                    element("label", { className: "block text-xs font-medium text-ink-primary mb-1" }, "Official Email Address"),
                    element("input", { type: "email", value: newEmail, onChange: (e) => setNewEmail(e.target.value), placeholder: "ramesh.c@infrapulse.gov.in", required: true, className: "w-full px-3 py-2 text-xs border border-surface-border rounded-lg outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500" })),
                element("div", null,
                    element("label", { className: "block text-xs font-medium text-ink-primary mb-1" }, "Temporary Password"),
                    element("input", { type: "password", value: newPassword, onChange: (e) => setNewPassword(e.target.value), placeholder: "Minimum 8 characters", required: true, minLength: 8, className: "w-full px-3 py-2 text-xs border border-surface-border rounded-lg outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500" })),
                element("div", null,
                    element("label", { className: "block text-xs font-medium text-ink-primary mb-1" }, "Contact Phone"),
                    element("input", { type: "text", value: newPhone, onChange: (e) => setNewPhone(e.target.value), placeholder: "+91 98450 99887", className: "w-full px-3 py-2 text-xs border border-surface-border rounded-lg outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500" })),
                element("div", null,
                    element("label", { className: "block text-xs font-medium text-ink-primary mb-1" }, "Assigned Operational Role"),
                    element("select", { value: newRole, onChange: (e) => setNewRole(e.target.value), className: "w-full px-3 py-2 text-xs border border-surface-border rounded-lg outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 bg-white" },
                        element("option", { value: "PROJECT_MANAGER" }, "PROJECT_MANAGER (Projects, Zones & Work Allocation)"),
                        element("option", { value: "VENDOR" }, "VENDOR (Work Execution & Evidence Submissions)"),
                        element("option", { value: "FIELD_ENGINEER" }, "FIELD_ENGINEER (Quality Inspections & Site QA)"),
                        element("option", { value: "FINANCE_OFFICER" }, "FINANCE_OFFICER (Milestones & Escrow Payments)"),
                        element("option", { value: "PLATFORM_ADMIN" }, "PLATFORM_ADMIN (Full Platform Governance)"))),
                element("div", { className: "pt-3 border-t border-surface-border flex justify-end gap-2" },
                    element("button", { type: "button", onClick: () => setAddModalOpen(false), className: "px-3 py-2 text-xs text-ink-secondary hover:bg-slate-100 rounded-lg transition-colors" }, "Cancel"),
                    element("button", { type: "submit", disabled: submitting, className: "px-4 py-2 text-xs bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-[0_2px_8px_rgba(37,99,235,0.22)] rounded-lg font-medium shadow-sm disabled:opacity-50 transition-colors" }, submitting ? 'Creating User...' : 'Provision User')))),
        element(Modal, { isOpen: editRoleModalOpen, onClose: () => setEditRoleModalOpen(false), title: "Modify User Role", subtitle: `Update role assignment for ${selectedUser?.fullName} (${selectedUser?.email}).` },
            element("form", { onSubmit: handleUpdateRole, className: "space-y-4" },
                actionError && (element("div", { className: "p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs flex items-center gap-2" },
                    element(AlertTriangle, { className: "w-4 h-4 shrink-0" }),
                    element("span", null, actionError))),
                element("div", null,
                    element("label", { className: "block text-xs font-medium text-ink-primary mb-1" }, "Select New Role"),
                    element("select", { value: targetRole, onChange: (e) => setTargetRole(e.target.value), className: "w-full px-3 py-2 text-xs border border-surface-border rounded-lg outline-none bg-white" },
                        element("option", { value: "PLATFORM_ADMIN" }, "PLATFORM_ADMIN \u2014 Full Platform Governance"),
                        element("option", { value: "PROJECT_MANAGER" }, "PROJECT_MANAGER \u2014 Projects & Allocation"),
                        element("option", { value: "VENDOR" }, "VENDOR \u2014 Execution & Evidence"),
                        element("option", { value: "FIELD_ENGINEER" }, "FIELD_ENGINEER \u2014 Field Inspections & QA"),
                        element("option", { value: "FINANCE_OFFICER" }, "FINANCE_OFFICER \u2014 Escrow & Disbursements"))),
                element("p", { className: "text-[11px] text-ink-muted" }, "Note: You cannot demote your own account or remove the final active Platform Administrator."),
                element("div", { className: "pt-3 border-t border-surface-border flex justify-end gap-2" },
                    element("button", { type: "button", onClick: () => setEditRoleModalOpen(false), className: "px-3 py-2 text-xs text-ink-secondary hover:bg-slate-100 rounded-lg transition-colors" }, "Cancel"),
                    element("button", { type: "submit", disabled: submitting, className: "px-4 py-2 text-xs bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-[0_2px_8px_rgba(37,99,235,0.22)] rounded-lg font-medium disabled:opacity-50 transition-colors" }, submitting ? 'Updating...' : 'Save Role Assignment')))),
        element(Modal, { isOpen: statusModalOpen, onClose: () => setStatusModalOpen(false), title: "Update Account Status", subtitle: `Modify operational status for ${selectedUser?.fullName}.` },
            element("form", { onSubmit: handleUpdateStatus, className: "space-y-4" },
                actionError && (element("div", { className: "p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs flex items-center gap-2" },
                    element(AlertTriangle, { className: "w-4 h-4 shrink-0" }),
                    element("span", null, actionError))),
                element("div", null,
                    element("label", { className: "block text-xs font-medium text-ink-primary mb-1" }, "Account Status"),
                    element("select", { value: targetStatus, onChange: (e) => setTargetStatus(e.target.value), className: "w-full px-3 py-2 text-xs border border-surface-border rounded-lg outline-none bg-white" },
                        element("option", { value: "ACTIVE" }, "ACTIVE \u2014 Account operational"),
                        element("option", { value: "INACTIVE" }, "INACTIVE \u2014 Sign in disabled"),
                        element("option", { value: "LOCKED" }, "LOCKED \u2014 Account security lock"))),
                element("div", { className: "pt-3 border-t border-surface-border flex justify-end gap-2" },
                    element("button", { type: "button", onClick: () => setStatusModalOpen(false), className: "px-3 py-2 text-xs text-ink-secondary hover:bg-slate-100 rounded-lg transition-colors" }, "Cancel"),
                    element("button", { type: "submit", disabled: submitting, className: "px-4 py-2 text-xs bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-[0_2px_8px_rgba(37,99,235,0.22)] rounded-lg font-medium disabled:opacity-50 transition-colors" }, submitting ? 'Updating...' : 'Save Status'))))));
};
