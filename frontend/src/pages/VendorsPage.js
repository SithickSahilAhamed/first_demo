import {element,Fragment,localSignal,derive,observe,stable,reference,authState,themeState} from "../view";

import { routeNavigate } from '../navigation';
import { Building2, Plus, Mail, Phone, MapPin, RefreshCw, AlertCircle, ChevronRight, ChevronLeft } from "../icons";
import { PageContainer } from '../components/layout/PageContainer';
import { PageHeader } from '../components/common/PageHeader';
import { SearchInput } from '../components/common/SearchInput';
import { FilterBar } from '../components/common/FilterBar';
import { StatusBadge } from '../components/common/StatusBadge';
import { EmptyState } from '../components/common/EmptyState';
import { Modal } from '../components/common/Modal';
import { vendorService } from '../services/vendorService';

const ALL_CATEGORIES = [
    'TRENCHING',
    'UNDERGROUND_CABLE_INSTALLATION',
    'BACKFILLING',
    'ROAD_RESURFACING',
    'FINAL_INSPECTION',
    'OTHER',
];
export const VendorsPage = () => {
    const navigate = routeNavigate();
    const { user, hasPermission } = authState();
    const [vendors, setVendors] = localSignal([]);
    const [totalElements, setTotalElements] = localSignal(0);
    const [totalPages, setTotalPages] = localSignal(0);
    const [page, setPage] = localSignal(0);
    const pageSize = 8;
    const [search, setSearch] = localSignal('');
    const [statusFilter, setStatusFilter] = localSignal('ALL');
    const [categoryFilter, setCategoryFilter] = localSignal('ALL');
    const [loading, setLoading] = localSignal(true);
    const [error, setError] = localSignal(null);
    // Register Vendor Modal
    const [registerModal, setRegisterModal] = localSignal(false);
    const [submitting, setSubmitting] = localSignal(false);
    const [formErrors, setFormErrors] = localSignal({});
    const [createForm, setCreateForm] = localSignal({
        companyName: '',
        contactPerson: '',
        email: '',
        phoneNumber: '',
        alternatePhone: '',
        addressLine: '',
        city: '',
        district: '',
        state: '',
        pincode: '',
        gstNumber: '',
        registrationNumber: '',
        serviceCategories: ['TRENCHING'],
    });
    const fetchVendors = stable(async () => {
        try {
            setLoading(true);
            setError(null);
            const res = await vendorService.getVendors({
                search: search.trim() || undefined,
                status: statusFilter !== 'ALL' ? statusFilter : undefined,
                category: categoryFilter !== 'ALL' ? categoryFilter : undefined,
                page,
                size: pageSize,
            });
            setVendors(res.content);
            setTotalElements(res.totalElements);
            setTotalPages(res.totalPages);
        }
    catch(err){setVendors([]);setTotalElements(0);setError(err.response?.data?.message||err.message);}
        finally {
            setLoading(false);
        }
    }, [search, statusFilter, categoryFilter, page]);
    observe(() => {
        fetchVendors();
    }, [fetchVendors]);
    const canCreate = user?.role === 'PLATFORM_ADMIN' || hasPermission('VENDOR_CREATE');
    const handleOpenRegisterModal = () => {
        setRegisterModal(true);
        setFormErrors({});
        setCreateForm({
            companyName: '',
            contactPerson: '',
            email: '',
            phoneNumber: '',
            alternatePhone: '',
            addressLine: '',
            city: '',
            district: '',
            state: '',
            pincode: '',
            gstNumber: '',
            registrationNumber: '',
            serviceCategories: ['TRENCHING'],
        });
    };
    const toggleCategory = (cat) => {
        setCreateForm((prev) => {
            const exists = prev.serviceCategories.includes(cat);
            if (exists) {
                return { ...prev, serviceCategories: prev.serviceCategories.filter((c) => c !== cat) };
            }
            else {
                return { ...prev, serviceCategories: [...prev.serviceCategories, cat] };
            }
        });
    };
    const validateForm = () => {
        const errors = {};
        if (!createForm.companyName.trim())
            errors.companyName = 'Company name is required';
        if (!createForm.contactPerson.trim())
            errors.contactPerson = 'Contact person is required';
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(createForm.email.trim())) {
            errors.email = 'Valid email is required';
        }
        if (!createForm.phoneNumber.trim())
            errors.phoneNumber = 'Phone number is required';
        if (!/^[1-9][0-9]{5}$/.test(createForm.pincode.trim())) {
            errors.pincode = 'PIN code must be a valid 6-digit postal code';
        }
        if (createForm.serviceCategories.length === 0) {
            errors.serviceCategories = 'Select at least one qualified service category';
        }
        setFormErrors(errors);
        return Object.keys(errors).length === 0;
    };
    const handleRegisterSubmit = async (e) => {
        e.preventDefault();
        if (!validateForm())
            return;
        try {
            setSubmitting(true);
            await vendorService.createVendor({
                ...createForm,
                companyName: createForm.companyName.trim(),
                contactPerson: createForm.contactPerson.trim(),
                email: createForm.email.trim().toLowerCase(),
                phoneNumber: createForm.phoneNumber.trim(),
                pincode: createForm.pincode.trim(),
            });
            setRegisterModal(false);
            setPage(0);
            await fetchVendors();
        }
    catch(err){alert(err.response?.data?.message||err.message);}
        finally {
            setSubmitting(false);
        }
    };
    const filterOptions = [
        { label: 'All Contractors', value: 'ALL' },
        { label: 'Active', value: 'ACTIVE' },
        { label: 'Pending Verification', value: 'PENDING_VERIFICATION' },
        { label: 'Suspended', value: 'SUSPENDED' },
    ];
    return (element(PageContainer, null,
        element(PageHeader, { title: "Contractors", subtitle: "Find contractors by service, project or certification.", badge: element("span", { className: "px-2.5 py-1 text-xs font-semibold bg-slate-100 text-slate-700 rounded-full border border-slate-200" },
                totalElements,
                " Contractors Empanelled"), actions: canCreate ? (element("button", { onClick: handleOpenRegisterModal, className: "flex items-center gap-2 px-3.5 py-2 bg-[#2563EB] text-white shadow-[0_2px_8px_rgba(37,99,235,0.22)] rounded-lg text-xs font-semibold hover:bg-[#1D4ED8] transition-all shadow-sm" },
                element(Plus, { className: "w-4 h-4 text-blue-400" }),
                element("span", null, "Register Vendor"))) : undefined }),
        element("div", { className: "flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 mb-6" },
            element(FilterBar, { options: filterOptions, selected: statusFilter, onSelect: (val) => { setStatusFilter(val); setPage(0); } }),
            element("div", { className: "flex flex-col sm:flex-row items-center gap-3" },
                element("select", { value: categoryFilter, onChange: (e) => { setCategoryFilter(e.target.value); setPage(0); }, className: "w-full sm:w-48 px-3 py-1.5 text-xs bg-white border border-surface-border rounded-lg text-ink-primary" },
                    element("option", { value: "ALL" }, "All Capabilities"),
                    ALL_CATEGORIES.map((cat) => (element("option", { key: cat, value: cat }, cat.replace(/_/g, ' '))))),
                element(SearchInput, { value: search, onChange: (val) => { setSearch(val); setPage(0); }, placeholder: "Search vendor, contact, code...", className: "w-full sm:w-64" }))),
        loading ? (element("div", { className: "flex flex-col items-center justify-center py-20 text-ink-muted" },
            element(RefreshCw, { className: "w-7 h-7 animate-spin text-blue-600 mb-2" }),
            element("p", { className: "text-xs font-medium" }, "Fetching contractor registry..."))) : error ? (element("div", { className: "p-6 bg-red-50 border border-red-200 rounded-xl text-center max-w-lg mx-auto" },
            element(AlertCircle, { className: "w-8 h-8 text-red-500 mx-auto mb-2" }),
            element("p", { className: "text-xs font-bold text-red-900 mb-1" }, "Failed to Load Contractors"),
            element("p", { className: "text-xs text-red-700 mb-3" }, error),
            element("button", { onClick: () => fetchVendors(), className: "px-3 py-1.5 bg-red-600 text-white rounded text-xs font-semibold hover:bg-red-700" }, "Retry"))) : vendors.length === 0 ? (element(EmptyState, { icon: Building2, title: "No Contractors Found", description: "Try broadening your search query or selecting a different status filter.", action: element("button", { onClick: () => { setSearch(''); setStatusFilter('ALL'); setCategoryFilter('ALL'); setPage(0); }, className: "px-3.5 py-1.5 bg-slate-100 text-xs font-semibold rounded-lg hover:bg-slate-200" }, "Reset Filters") })) : (element(Fragment, null,
            element("div", { className: "grid grid-cols-1 md:grid-cols-2 gap-5 mb-6" }, vendors.map((vendor) => (element("div", { key: vendor.id, onClick: () => navigate(`/vendors/${vendor.id}`), className: "bg-white rounded-xl p-5 border border-surface-border shadow-card hover:shadow-card-hover hover:border-blue-500/30 transition-all cursor-pointer flex flex-col justify-between group" },
                element("div", null,
                    element("div", { className: "flex items-start justify-between gap-3 mb-2" },
                        element("div", null,
                            element("div", { className: "flex items-center gap-2" },
                                element("span", { className: "text-[10px] font-mono font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200" }, vendor.vendorCode),
                                element("span", { className: "text-[11px] text-ink-muted" },
                                    "Registered ",
                                    new Date(vendor.createdAt).toLocaleDateString())),
                            element("h3", { className: "text-base font-bold text-ink-primary mt-1 group-hover:text-blue-600 transition-colors" }, vendor.companyName)),
                        element(StatusBadge, { status: vendor.status, size: "sm" })),
                    element("div", { className: "text-xs text-ink-secondary space-y-1.5 mt-3 mb-4" },
                        element("div", { className: "flex items-center gap-2" },
                            element(Building2, { className: "w-3.5 h-3.5 text-ink-muted" }),
                            element("span", null,
                                "Contact: ",
                                element("strong", null, vendor.contactPerson))),
                        element("div", { className: "flex flex-wrap items-center gap-4 text-[11px]" },
                            element("span", { className: "flex items-center gap-1" },
                                element(Mail, { className: "w-3 h-3 text-ink-muted" }),
                                element("span", null, vendor.email)),
                            element("span", { className: "flex items-center gap-1" },
                                element(Phone, { className: "w-3 h-3 text-ink-muted" }),
                                element("span", null, vendor.phoneNumber))),
                        vendor.city && (element("div", { className: "flex items-center gap-1 text-[11px] text-ink-muted" },
                            element(MapPin, { className: "w-3 h-3 text-ink-muted" }),
                            element("span", null,
                                [vendor.city, vendor.state].filter(Boolean).join(', '),
                                " (PIN ",
                                vendor.pincode,
                                ")")))),
                    element("div", { className: "flex flex-wrap gap-1.5 mb-4" }, vendor.serviceCategories.map((cat) => (element("span", { key: cat, className: "px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-100 text-slate-700 border border-slate-200" }, cat.replace(/_/g, ' ')))))),
                element("div", { className: "pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-ink-secondary" },
                    element("span", { className: "text-[11px]" },
                        "Active Corridors: ",
                        element("strong", null, vendor.activeProjectsCount)),
                    element("span", { className: "text-blue-600 font-semibold group-hover:translate-x-0.5 transition-transform flex items-center gap-0.5 text-xs" },
                        "Inspect Dossier ",
                        element(ChevronRight, { className: "w-3.5 h-3.5" }))))))),
            totalPages > 1 && (element("div", { className: "flex items-center justify-between pt-4 border-t border-surface-border text-xs text-ink-secondary" },
                element("span", null,
                    "Showing ",
                    element("strong", null, page * pageSize + 1),
                    " to",
                    ' ',
                    element("strong", null, Math.min((page + 1) * pageSize, totalElements)),
                    " of",
                    ' ',
                    element("strong", null, totalElements),
                    " contractors"),
                element("div", { className: "flex items-center gap-2" },
                    element("button", { disabled: page === 0, onClick: () => setPage((p) => Math.max(0, p - 1)), className: "px-2.5 py-1.5 border border-surface-border rounded-lg bg-white disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 flex items-center gap-1" },
                        element(ChevronLeft, { className: "w-3.5 h-3.5" }),
                        element("span", null, "Previous")),
                    element("span", { className: "px-2 font-medium" },
                        "Page ",
                        page + 1,
                        " of ",
                        totalPages),
                    element("button", { disabled: page >= totalPages - 1, onClick: () => setPage((p) => p + 1), className: "px-2.5 py-1.5 border border-surface-border rounded-lg bg-white disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 flex items-center gap-1" },
                        element("span", null, "Next"),
                        element(ChevronRight, { className: "w-3.5 h-3.5" }))))))),
        element(Modal, { isOpen: registerModal, onClose: () => setRegisterModal(false), title: "Register Infrastructure Contractor", subtitle: "Newly registered vendors enter PENDING_VERIFICATION until administrative certification." },
            element("form", { onSubmit: handleRegisterSubmit, className: "space-y-3 text-xs max-h-[70vh] overflow-y-auto pr-1" },
                element("div", null,
                    element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Company / Entity Name *"),
                    element("input", { type: "text", placeholder: "e.g. Apex Infrastructure Services Pvt Ltd", value: createForm.companyName, onChange: (e) => setCreateForm({ ...createForm, companyName: e.target.value }), className: `w-full px-3 py-2 border rounded-lg ${formErrors.companyName ? 'border-red-500 bg-red-50' : 'border-surface-border'}` }),
                    formErrors.companyName && element("p", { className: "text-[11px] text-red-600 mt-0.5" }, formErrors.companyName)),
                element("div", { className: "grid grid-cols-2 gap-3" },
                    element("div", null,
                        element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Primary Representative *"),
                        element("input", { type: "text", placeholder: "e.g. Rajesh Kumar", value: createForm.contactPerson, onChange: (e) => setCreateForm({ ...createForm, contactPerson: e.target.value }), className: `w-full px-3 py-2 border rounded-lg ${formErrors.contactPerson ? 'border-red-500 bg-red-50' : 'border-surface-border'}` }),
                        formErrors.contactPerson && element("p", { className: "text-[11px] text-red-600 mt-0.5" }, formErrors.contactPerson)),
                    element("div", null,
                        element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Official Email *"),
                        element("input", { type: "email", placeholder: "e.g. contact@apexinfra.example", value: createForm.email, onChange: (e) => setCreateForm({ ...createForm, email: e.target.value }), className: `w-full px-3 py-2 border rounded-lg ${formErrors.email ? 'border-red-500 bg-red-50' : 'border-surface-border'}` }),
                        formErrors.email && element("p", { className: "text-[11px] text-red-600 mt-0.5" }, formErrors.email))),
                element("div", { className: "grid grid-cols-2 gap-3" },
                    element("div", null,
                        element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Phone Number *"),
                        element("input", { type: "text", placeholder: "e.g. +91 98765 43210", value: createForm.phoneNumber, onChange: (e) => setCreateForm({ ...createForm, phoneNumber: e.target.value }), className: `w-full px-3 py-2 border rounded-lg ${formErrors.phoneNumber ? 'border-red-500 bg-red-50' : 'border-surface-border'}` }),
                        formErrors.phoneNumber && element("p", { className: "text-[11px] text-red-600 mt-0.5" }, formErrors.phoneNumber)),
                    element("div", null,
                        element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Alternate Phone"),
                        element("input", { type: "text", placeholder: "e.g. +91 98765 43219", value: createForm.alternatePhone, onChange: (e) => setCreateForm({ ...createForm, alternatePhone: e.target.value }), className: "w-full px-3 py-2 border border-surface-border rounded-lg" }))),
                element("div", null,
                    element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Business Address"),
                    element("input", { type: "text", placeholder: "e.g. Plot 14, Guindy Industrial Estate", value: createForm.addressLine, onChange: (e) => setCreateForm({ ...createForm, addressLine: e.target.value }), className: "w-full px-3 py-2 border border-surface-border rounded-lg" })),
                element("div", { className: "grid grid-cols-3 gap-3" },
                    element("div", null,
                        element("label", { className: "block font-semibold text-ink-primary mb-1" }, "City"),
                        element("input", { type: "text", placeholder: "e.g. Chennai", value: createForm.city, onChange: (e) => setCreateForm({ ...createForm, city: e.target.value }), className: "w-full px-3 py-2 border border-surface-border rounded-lg" })),
                    element("div", null,
                        element("label", { className: "block font-semibold text-ink-primary mb-1" }, "District"),
                        element("input", { type: "text", placeholder: "e.g. Chennai", value: createForm.district, onChange: (e) => setCreateForm({ ...createForm, district: e.target.value }), className: "w-full px-3 py-2 border border-surface-border rounded-lg" })),
                    element("div", null,
                        element("label", { className: "block font-semibold text-ink-primary mb-1" }, "PIN Code (6 digits) *"),
                        element("input", { type: "text", placeholder: "e.g. 600032", maxLength: 6, value: createForm.pincode, onChange: (e) => setCreateForm({ ...createForm, pincode: e.target.value }), className: `w-full px-3 py-2 border rounded-lg font-mono ${formErrors.pincode ? 'border-red-500 bg-red-50' : 'border-surface-border'}` }),
                        formErrors.pincode && element("p", { className: "text-[11px] text-red-600 mt-0.5" }, formErrors.pincode))),
                element("div", { className: "grid grid-cols-2 gap-3" },
                    element("div", null,
                        element("label", { className: "block font-semibold text-ink-primary mb-1" }, "State"),
                        element("input", { type: "text", placeholder: "e.g. Tamil Nadu", value: createForm.state, onChange: (e) => setCreateForm({ ...createForm, state: e.target.value }), className: "w-full px-3 py-2 border border-surface-border rounded-lg" })),
                    element("div", null,
                        element("label", { className: "block font-semibold text-ink-primary mb-1" }, "GST Number (Optional)"),
                        element("input", { type: "text", placeholder: "e.g. 33AAAAA0000A1Z5", value: createForm.gstNumber, onChange: (e) => setCreateForm({ ...createForm, gstNumber: e.target.value }), className: "w-full px-3 py-2 border border-surface-border rounded-lg" }))),
                element("div", null,
                    element("label", { className: "block font-semibold text-ink-primary mb-1" }, "Qualified Service Capabilities *"),
                    element("div", { className: "grid grid-cols-2 gap-1.5 p-2.5 bg-slate-50 rounded-lg border border-slate-200" }, ALL_CATEGORIES.map((cat) => (element("label", { key: cat, className: "flex items-center gap-2 cursor-pointer text-[11px]" },
                        element("input", { type: "checkbox", checked: createForm.serviceCategories.includes(cat), onChange: () => toggleCategory(cat), className: "rounded border-slate-300 text-blue-600 focus:ring-blue-500" }),
                        element("span", null, cat.replace(/_/g, ' ')))))),
                    formErrors.serviceCategories && (element("p", { className: "text-[11px] text-red-600 mt-0.5" }, formErrors.serviceCategories))),
                element("div", { className: "flex justify-end gap-2 pt-3 border-t border-slate-200" },
                    element("button", { type: "button", onClick: () => setRegisterModal(false), className: "px-3 py-1.5 text-ink-secondary hover:text-ink-primary" }, "Cancel"),
                    element("button", { type: "submit", disabled: submitting, className: "px-4 py-1.5 bg-[#2563EB] text-white shadow-[0_2px_8px_rgba(37,99,235,0.22)] rounded-lg font-semibold hover:bg-[#1D4ED8] disabled:opacity-50" }, submitting ? 'Registering...' : 'Register Contractor'))))));
};
