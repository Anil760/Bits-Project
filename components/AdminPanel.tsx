
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useI18n } from '../hooks/useI18n';
import { useToast } from '../hooks/useToast';
import { useAuth } from '../hooks/useAuth';
import type { Farmer, FeedProduct, Driver, AppSettings, FeedAssignment, MilkRates } from '../types';
import {
    fetchFarmers, fetchFeedProducts, addFarmer, updateFarmer, deleteFarmer,
    addFeedProduct, updateFeedProduct, deleteFeedProduct,
    fetchDrivers, addDriver, updateDriver, deleteDriver, fetchAppSettings, updateAppSettings,
    fetchPendingAssignments, assignFeed
} from '../services/apiService';
import { ArrowLeftIcon, SpinnerIcon, PlusIcon, PencilIcon, TrashIcon, ArrowUpTrayIcon, UserIcon, CurrencyRupeeIcon, WrenchScrewdriverIcon, DocumentChartBarIcon } from './icons/Icons';
import Modal from './Modal';
import FarmerForm from './SubscriberForm';
import FeedProductForm from './FeedProductForm';
import DriverForm from './DriverForm';
import { useIcons } from '../hooks/useIcons';
import IconPickerModal from './IconPickerModal';
import SettingsForm from './SettingsForm';
import TelegramSettingsForm from './TelegramSettingsForm';
import SecuritySettingsForm from './SecuritySettingsForm';
import BulkUpdateForm from './BulkUpdateForm';
import MilkImportModal from './MilkImportModal';
import Reports from './Reports';
import RatesForm from './RatesForm';
import AuditLogViewer from './AuditLogViewer';

type AdminView = 'farmers' | 'products' | 'drivers' | 'customize' | 'settings' | 'notifications' | 'security' | 'reports' | 'assignments' | 'rates' | 'audit';
type AdminCategory = 'Manage' | 'Operations' | 'System';

const CUSTOMIZABLE_ICONS: (keyof ReturnType<typeof useIcons>['iconConfig'])[] = [
    'home', 'milk', 'quality', 'feed', 'admin', 'sync', 'user', 'checkCircle', 'list', 'map', 'chevronRight', 'language', 'settings', 'customize', 'notifications', 'security'
];

const CATEGORY_MAP: Record<AdminCategory, AdminView[]> = {
    Manage: ['farmers', 'products', 'drivers'],
    Operations: ['assignments', 'rates', 'reports'],
    System: ['settings', 'audit', 'customize', 'notifications', 'security']
};

const AdminPanel: React.FC<{ onBack: () => void }> = ({ onBack }) => {
    const { t } = useI18n();
    const { addToast } = useToast();
    const { driver: currentDriver } = useAuth();
    const { getIcon, setIcon, iconConfig } = useIcons();

    const [activeCategory, setActiveCategory] = useState<AdminCategory>('Manage');
    const [view, setView] = useState<AdminView>('farmers');

    const [isLoading, setIsLoading] = useState(true);
    const [farmers, setFarmers] = useState<Farmer[]>([]);
    const [products, setProducts] = useState<FeedProduct[]>([]);
    const [drivers, setDrivers] = useState<Driver[]>([]);
    const [assignments, setAssignments] = useState<FeedAssignment[]>([]);
    const [appSettings, setAppSettings] = useState<AppSettings | null>(null);

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isBulkUpdateModalOpen, setIsBulkUpdateModalOpen] = useState(false);
    const [isMilkImportModalOpen, setIsMilkImportModalOpen] = useState(false);
    const [isAssignFeedModalOpen, setIsAssignFeedModalOpen] = useState(false);

    const [editingFarmer, setEditingFarmer] = useState<Farmer | null>(null);
    const [editingProduct, setEditingProduct] = useState<FeedProduct | null>(null);
    const [editingDriver, setEditingDriver] = useState<Driver | null>(null);
    const [isDeleting, setIsDeleting] = useState<{ type: string, id: number } | null>(null);

    // Feed Assignment State
    const [selectedFarmerId, setSelectedFarmerId] = useState<number | ''>('');
    const [selectedProductId, setSelectedProductId] = useState<number | ''>('');
    const [assignQuantity, setAssignQuantity] = useState<number>(1);

    // State for icon customization
    const [isIconPickerOpen, setIsIconPickerOpen] = useState(false);
    const [editingIconKey, setEditingIconKey] = useState<keyof typeof iconConfig | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [uploadingIconKey, setUploadingIconKey] = useState<keyof typeof iconConfig | null>(null);


    const loadData = useCallback(async () => {
        setIsLoading(true);
        try {
            if (view === 'farmers' || view === 'assignments') {
                const subs = await fetchFarmers(undefined, 'All');
                setFarmers(subs);
            }

            if (view === 'products' || view === 'assignments') {
                const prods = await fetchFeedProducts();
                setProducts(prods);
            }

            if (view === 'drivers') {
                const driverData = await fetchDrivers();
                setDrivers(driverData);
            }

            if (view === 'settings' || view === 'rates') {
                const settings = await fetchAppSettings();
                setAppSettings(settings);
            }

            if (view === 'assignments') {
                const pending = await fetchPendingAssignments();
                setAssignments(pending);
            }

        } catch (err) {
            addToast(err instanceof Error ? err.message : t('common.error.submissionFailed'), 'error');
        } finally {
            setIsLoading(false);
        }
    }, [view, t, addToast]);

    useEffect(() => {
        if (view !== 'customize' && view !== 'security' && view !== 'notifications' && view !== 'reports' && view !== 'audit') {
            loadData();
        } else {
            setIsLoading(false);
        }
    }, [loadData, view]);

    const handleCategoryChange = (category: AdminCategory) => {
        setActiveCategory(category);
        // If current view is not in new category, switch to first view of new category
        if (!CATEGORY_MAP[category].includes(view)) {
            setView(CATEGORY_MAP[category][0]);
        }
    };

    const closeModal = () => {
        setIsModalOpen(false);
        setIsAssignFeedModalOpen(false);
        setEditingFarmer(null);
        setEditingProduct(null);
        setEditingDriver(null);
        setIsDeleting(null);
        setSelectedFarmerId('');
        setSelectedProductId('');
        setAssignQuantity(1);
    }

    // --- Farmer Actions ---
    const handleAddFarmer = () => {
        setEditingFarmer(null);
        setIsModalOpen(true);
    }

    const handleEditFarmer = (sub: Farmer) => {
        setEditingFarmer(sub);
        setIsModalOpen(true);
    }

    const handleSaveFarmer = async (data: Omit<Farmer, 'id' | 'created_at'> | Partial<Farmer>) => {
        try {
            if (editingFarmer) { // Update
                await updateFarmer(editingFarmer.id, data as Partial<Farmer>);
            } else { // Create
                await addFarmer(data as Omit<Farmer, 'id' | 'created_at' | 'status' | 'last_submission_date'>);
            }
            addToast(t('toasts.farmerSaved'), 'success');
            closeModal();
            loadData();
        } catch (err) {
            addToast(err instanceof Error ? err.message : 'Failed to save', 'error');
            throw err;
        }
    }

    const handleDeleteFarmer = async () => {
        if (isDeleting && isDeleting.type === 'farmers') {
             try {
                await deleteFarmer(isDeleting.id);
                addToast(t('toasts.farmerDeleted'), 'success');
                closeModal();
                loadData();
             } catch(err) {
                addToast(err instanceof Error ? err.message : 'Failed to delete', 'error');
             }
        }
    }

    // --- Product Actions ---
    const handleAddProduct = () => {
        setEditingProduct(null);
        setIsModalOpen(true);
    }

    const handleEditProduct = (prod: FeedProduct) => {
        setEditingProduct(prod);
        setIsModalOpen(true);
    }

    const handleSaveProduct = async (data: Omit<FeedProduct, 'id' | 'created_at'> | Partial<FeedProduct>) => {
        try {
            if (editingProduct) { // Update
                await updateFeedProduct(editingProduct.id, data as Partial<FeedProduct>);
            } else { // Create
                await addFeedProduct(data as Omit<FeedProduct, 'id' | 'created_at'>);
            }
            addToast(t('toasts.productSaved'), 'success');
            closeModal();
            loadData();
        } catch (err) {
            addToast(err instanceof Error ? err.message : 'Failed to save product', 'error');
            throw err;
        }
    }

    const handleDeleteProduct = async () => {
        if (isDeleting && isDeleting.type === 'products') {
            try {
                await deleteFeedProduct(isDeleting.id);
                addToast(t('toasts.productDeleted'), 'success');
                closeModal();
                loadData();
            } catch (err) {
                addToast(err instanceof Error ? err.message : 'Failed to delete product', 'error');
            }
        }
    }

    // --- Driver Actions ---
    const handleAddDriver = () => {
        setEditingDriver(null);
        setIsModalOpen(true);
    }

    const handleEditDriver = (driver: Driver) => {
        setEditingDriver(driver);
        setIsModalOpen(true);
    }

    const handleSaveDriver = async (data: Omit<Driver, 'id' | 'created_at'> | Partial<Driver>) => {
        try {
            if (editingDriver) {
                await updateDriver(editingDriver.id, data as Partial<Driver>);
            } else {
                await addDriver(data as Omit<Driver, 'id' | 'created_at'>);
            }
            addToast(t('toasts.driverSaved'), 'success');
            closeModal();
            loadData();
        } catch (err) {
            addToast(err instanceof Error ? err.message : 'Failed to save driver', 'error');
            throw err;
        }
    }

    const handleDeleteDriver = async () => {
        if (isDeleting && isDeleting.type === 'drivers') {
            try {
                await deleteDriver(isDeleting.id);
                addToast(t('toasts.driverDeleted'), 'success');
                closeModal();
                loadData();
            } catch (err) {
                addToast(err instanceof Error ? err.message : 'Failed to delete driver', 'error');
            }
        }
    }

    // --- Settings Actions ---
    const handleSaveSettings = async (settings: AppSettings) => {
        try {
            await updateAppSettings(settings);
            addToast(t('toasts.settingsSaved'), 'success');
            loadData();
        } catch (err) {
            addToast(err instanceof Error ? err.message : 'Failed to save settings', 'error');
            throw err;
        }
    }

    // --- Rates Actions ---
    const handleSaveRates = async (rates: MilkRates) => {
        try {
            await updateAppSettings({ milkRates: rates });
            addToast(t('toasts.ratesSaved'), 'success');
            loadData();
        } catch (err) {
            addToast(err instanceof Error ? err.message : 'Failed to save rates', 'error');
            throw err;
        }
    }

    // --- Icon Customization Actions ---
    const handleOpenIconPicker = (key: keyof typeof iconConfig) => {
        setEditingIconKey(key);
        setIsIconPickerOpen(true);
    }

    const handleSelectIcon = (iconKey: string) => {
        if (editingIconKey) {
            setIcon(editingIconKey, iconKey);
        }
        setIsIconPickerOpen(false);
        setEditingIconKey(null);
    }

    const handleUploadClick = (key: keyof typeof iconConfig) => {
        setUploadingIconKey(key);
        fileInputRef.current?.click();
    };

    const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (file && uploadingIconKey) {
            if (file.type === 'image/png') {
                const reader = new FileReader();
                reader.onload = async (e) => {
                    const base64String = e.target?.result as string;
                    await setIcon(uploadingIconKey, base64String);
                    addToast(t('toasts.iconUploaded'), 'success');
                };
                reader.onerror = () => {
                    addToast(t('toasts.iconUploadFailed'), 'error');
                }
                reader.readAsDataURL(file);
            } else {
                addToast(t('toasts.iconUploadFailed'), 'error');
            }
        }
        // Reset file input to allow uploading the same file again
        if(event.target) {
            event.target.value = '';
        }
        setUploadingIconKey(null);
    };

    // --- Assignment Actions ---
    const handleAssignFeed = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedFarmerId || !selectedProductId) {
            addToast(t('adminPanel.error.requiredFields'), 'error');
            return;
        }
        try {
            const assignment = await assignFeed(Number(selectedFarmerId), Number(selectedProductId), assignQuantity);
            addToast(t('toasts.assignmentCreated', { otp: assignment.otp }), 'success');
            closeModal();
            loadData();
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Failed to assign';
            addToast(msg, 'error');
        }
    }


    const renderContent = () => {
        if (isLoading) {
            return <div className="flex justify-center items-center p-10"><SpinnerIcon className="h-8 w-8 animate-spin text-blue-600" /></div>;
        }

        if (view === 'farmers') {
            return (
                <div className="space-y-3">
                    {farmers.map(sub => (
                        <div key={sub.id} className="bg-white p-3 rounded-lg shadow-sm border border-gray-100 flex items-center justify-between">
                            <div className="flex items-center space-x-3">
                                <div className="relative">
                                    <div className={`w-10 h-10 rounded-full flex items-center justify-center overflow-hidden border ${sub.status === 'Active' ? 'border-green-200' : 'border-gray-200'}`}>
                                        {sub.image_url ? (
                                            <img src={sub.image_url} alt={sub.name} className="w-full h-full object-cover" />
                                        ) : (
                                            <UserIcon className="h-5 w-5 text-gray-400" />
                                        )}
                                    </div>
                                    <span className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white ${sub.status === 'Active' ? 'bg-green-500' : 'bg-gray-400'}`} title={sub.status}></span>
                                </div>
                                <div>
                                    <p className="font-semibold text-sm text-gray-800">{sub.name} <span className="text-gray-500 text-xs">({sub.code})</span></p>
                                    <p className="text-[10px] text-gray-500">
                                        {sub.shifts.map(s => t(`common.shift.${s.toLowerCase() as 'morning' | 'evening'}`)).join(', ') || 'No shifts'}
                                    </p>
                                </div>
                            </div>
                            <div className="space-x-1 flex">
                                <button onClick={() => handleEditFarmer(sub)} className="p-2 hover:bg-blue-50 rounded-full transition-colors"><PencilIcon className="h-5 w-5 text-blue-600" /></button>
                                <button onClick={() => setIsDeleting({type: 'farmers', id: sub.id})} className="p-2 hover:bg-red-50 rounded-full transition-colors"><TrashIcon className="h-5 w-5 text-red-500" /></button>
                            </div>
                        </div>
                    ))}
                </div>
            );
        }

        if (view === 'products') {
             return (
                <div className="space-y-3">
                    {products.map(prod => (
                        <div key={prod.id} className="bg-white p-3 rounded-lg shadow-sm border border-gray-100 flex items-center justify-between">
                            <div className="flex items-center space-x-3">
                                <img src={prod.image_url} alt={prod.name} className="h-12 w-12 rounded-md object-cover bg-gray-100 border border-gray-200"/>
                                <div>
                                    <p className="font-semibold text-gray-800">{prod.name}</p>
                                    <p className="text-sm text-gray-600">₹{prod.price.toFixed(2)}</p>
                                </div>
                            </div>
                            <div className="space-x-1 flex">
                                <button onClick={() => handleEditProduct(prod)} className="p-2 hover:bg-blue-50 rounded-full transition-colors"><PencilIcon className="h-5 w-5 text-blue-600" /></button>
                                <button onClick={() => setIsDeleting({type: 'products', id: prod.id})} className="p-2 hover:bg-red-50 rounded-full transition-colors"><TrashIcon className="h-5 w-5 text-red-500" /></button>
                            </div>
                        </div>
                    ))}
                </div>
            );
        }

        if (view === 'drivers') {
            return (
                <div className="space-y-3">
                    {drivers.map(driver => (
                        <div key={driver.id} className="bg-white p-3 rounded-lg shadow-sm border border-gray-100 flex items-center justify-between">
                            <div>
                                <p className="font-semibold text-gray-800">{driver.name}</p>
                                <p className="text-sm text-gray-500">{driver.mobile_number}</p>
                            </div>
                            <div className="space-x-1 flex">
                                <button onClick={() => handleEditDriver(driver)} className="p-2 hover:bg-blue-50 rounded-full transition-colors"><PencilIcon className="h-5 w-5 text-blue-600" /></button>
                                <button onClick={() => setIsDeleting({type: 'drivers', id: driver.id})} className="p-2 hover:bg-red-50 rounded-full transition-colors"><TrashIcon className="h-5 w-5 text-red-500" /></button>
                            </div>
                        </div>
                    ))}
                </div>
            )
        }

        if (view === 'assignments') {
            return (
                <div className="space-y-3">
                    {assignments.length === 0 ? (
                        <p className="text-center text-gray-500 py-8">{t('feedAssignment.noAssignments')}</p>
                    ) : (
                        assignments.map(assign => (
                            <div key={assign.id} className="bg-white p-3 rounded-lg shadow-sm border-l-4 border-orange-500 flex items-center justify-between">
                                <div>
                                    <div className="flex items-center space-x-2">
                                        <span className="font-bold text-gray-800">{assign.farmer?.name}</span>
                                        <span className="text-xs bg-gray-100 px-1.5 rounded">{assign.farmer?.code}</span>
                                    </div>
                                    <div className="text-sm text-gray-600 mt-1">
                                        {assign.product?.name} <span className="font-semibold">x{assign.quantity}</span>
                                    </div>
                                    <div className="text-xs text-gray-400 mt-1">
                                        {new Date(assign.created_at).toLocaleDateString()}
                                    </div>
                                </div>
                                <div className="text-right bg-gray-50 p-2 rounded-md border border-gray-100">
                                    <p className="text-[10px] text-gray-500 uppercase tracking-wider">OTP</p>
                                    <p className="text-xl font-mono font-bold text-blue-600 tracking-widest">{assign.otp}</p>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            );
        }

        if (view === 'rates' && appSettings) {
            return <RatesForm rates={appSettings.milkRates} onSave={handleSaveRates} />;
        }

        if (view === 'settings' && appSettings) {
            return <SettingsForm settings={appSettings} onSave={handleSaveSettings} />;
        }

        if (view === 'audit') {
            return <AuditLogViewer />;
        }

        if (view === 'customize') {
            return (
                <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100 space-y-6">
                    <div>
                        <h3 className="text-lg font-medium leading-6 text-gray-900">{t('adminPanel.customization.title')}</h3>
                        <p className="mt-1 text-sm text-gray-500">{t('adminPanel.customization.description')}</p>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {CUSTOMIZABLE_ICONS.map(iconKey => {
                            const Icon = getIcon(iconKey);
                            return (
                                <div key={String(iconKey)} className="p-4 border rounded-lg space-y-3 bg-gray-50">
                                    <span className="text-sm font-semibold text-gray-800 block">
                                        {t(`adminPanel.customization.${String(iconKey)}`)}
                                    </span>
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center justify-center h-10 w-10 bg-white rounded-md shadow-sm border border-gray-200">
                                            <Icon className="h-6 w-6 text-gray-700" />
                                        </div>
                                        <div className="flex items-center space-x-2">
                                            <button
                                                onClick={() => handleUploadClick(iconKey)}
                                                className="px-3 py-1.5 text-xs font-medium bg-white border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 flex items-center space-x-1.5"
                                            >
                                                <ArrowUpTrayIcon className="h-3 w-3" />
                                                <span>{t('adminPanel.buttons.upload')}</span>
                                            </button>
                                            <button
                                                onClick={() => handleOpenIconPicker(iconKey)}
                                                className="px-3 py-1.5 text-xs font-medium bg-blue-50 text-blue-700 border border-blue-100 rounded-md hover:bg-blue-100"
                                            >
                                                {t('adminPanel.buttons.change')}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )
        }

        if (view === 'notifications') {
            return <TelegramSettingsForm />;
        }

        if (view === 'security') {
            return <SecuritySettingsForm />;
        }

        if (view === 'reports') {
            return <Reports />;
        }

        return null;
    }

    let isAdding = false;
    let modalTitle = '';
    if (isModalOpen) {
        if (view === 'farmers') {
            isAdding = !editingFarmer;
            modalTitle = isAdding ? t('adminPanel.modal.addFarmerTitle') : t('adminPanel.modal.editFarmerTitle');
        } else if (view === 'products') {
            isAdding = !editingProduct;
            modalTitle = isAdding ? t('adminPanel.modal.addProductTitle') : t('adminPanel.modal.editProductTitle');
        } else if (view === 'drivers') {
            isAdding = !editingDriver;
            modalTitle = isAdding ? t('adminPanel.modal.addDriverTitle') : t('adminPanel.modal.editDriverTitle');
        }
    }

    const AdminIcon = getIcon('admin');

    // Category Icons
    const ManageIcon = UserIcon;
    const OperationsIcon = CurrencyRupeeIcon;
    const SystemIcon = WrenchScrewdriverIcon;

    // Feature Icons
    const UserIconFeature = getIcon('user');
    const FeedIconFeature = getIcon('feed');
    const SettingsIconFeature = getIcon('settings');
    const CustomizeIconFeature = getIcon('customize');
    const NotificationsIconFeature = getIcon('notifications');
    const SecurityIconFeature = getIcon('security');
    const ReportsIconFeature = getIcon('list');
    const AssignmentIconFeature = getIcon('feed');
    const RatesIconFeature = getIcon('quality');
    const AuditIconFeature = DocumentChartBarIcon; // For Audit Log

    const getFeatureIcon = (v: AdminView) => {
        switch(v) {
            case 'farmers': return UserIconFeature;
            case 'products': return FeedIconFeature;
            case 'drivers': return UserIconFeature;
            case 'assignments': return AssignmentIconFeature;
            case 'rates': return RatesIconFeature;
            case 'reports': return ReportsIconFeature;
            case 'settings': return SettingsIconFeature;
            case 'customize': return CustomizeIconFeature;
            case 'notifications': return NotificationsIconFeature;
            case 'security': return SecurityIconFeature;
            case 'audit': return AuditIconFeature;
            default: return UserIconFeature;
        }
    }

    const getFeatureLabel = (v: AdminView) => {
        switch(v) {
            case 'farmers': return t('adminPanel.farmersTab');
            case 'products': return t('adminPanel.productsTab');
            case 'drivers': return t('adminPanel.driversTab');
            case 'assignments': return t('adminPanel.assignmentsTab');
            case 'rates': return "Rates";
            case 'reports': return t('adminPanel.reportsTab');
            case 'settings': return t('adminPanel.settingsTab');
            case 'customize': return t('adminPanel.customizationTab');
            case 'notifications': return t('adminPanel.notificationsTab');
            case 'security': return t('adminPanel.securityTab');
            case 'audit': return "Audit Logs";
            default: return v;
        }
    }


    return (
        <div className="space-y-4 pb-8">
            <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept="image/png"
                style={{ display: 'none' }}
            />
            <header className="flex items-center justify-between sticky top-16 bg-gray-100 z-20 py-2">
                <button onClick={onBack} className="p-2 rounded-full hover:bg-gray-200 transition-colors">
                    <ArrowLeftIcon className="h-6 w-6 text-gray-700" />
                </button>
                <div className="flex items-center space-x-2">
                    <AdminIcon className="h-6 w-6 text-gray-700" />
                    <h1 className="text-xl font-bold text-gray-800">{t('adminPanel.title')}</h1>
                </div>
                <div className="w-10"></div>
            </header>

            {/* Level 1: Category Tabs - Segmented Control Style */}
            <div className="flex p-1 rounded-xl bg-white shadow-sm border border-gray-200">
                <CategoryButton
                    label="Manage"
                    icon={ManageIcon}
                    isActive={activeCategory === 'Manage'}
                    onClick={() => handleCategoryChange('Manage')}
                />
                <CategoryButton
                    label="Operations"
                    icon={OperationsIcon}
                    isActive={activeCategory === 'Operations'}
                    onClick={() => handleCategoryChange('Operations')}
                />
                <CategoryButton
                    label="System"
                    icon={SystemIcon}
                    isActive={activeCategory === 'System'}
                    onClick={() => handleCategoryChange('System')}
                />
            </div>

            {/* Level 2: Feature Tabs (Responsive Grid) */}
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
                 {CATEGORY_MAP[activeCategory].map(v => (
                     <TabButton
                        key={v}
                        text={getFeatureLabel(v)}
                        icon={getFeatureIcon(v)}
                        isActive={view === v}
                        onClick={() => setView(v)}
                     />
                 ))}
            </div>

            {/* Action Bar (Contextual) */}
            <div className="flex justify-end items-center min-h-[32px] gap-2">
                 {view === 'farmers' && (
                    <button
                        onClick={() => setIsBulkUpdateModalOpen(true)}
                        className="flex items-center space-x-2 text-xs font-medium text-gray-700 bg-white border border-gray-300 px-3 py-2 rounded-lg shadow-sm hover:bg-gray-50 transition-colors"
                    >
                        <ArrowUpTrayIcon className="h-4 w-4" />
                        <span>{t('adminPanel.buttons.bulkUpdate')}</span>
                    </button>
                )}
                {view === 'reports' && (
                    <button
                        onClick={() => setIsMilkImportModalOpen(true)}
                        className="flex items-center space-x-2 text-xs font-medium text-green-700 bg-green-50 border border-green-200 px-3 py-2 rounded-lg shadow-sm hover:bg-green-100 transition-colors"
                    >
                        <ArrowUpTrayIcon className="h-4 w-4" />
                        <span>{t('adminPanel.buttons.importMilk')}</span>
                    </button>
                )}
                {view === 'assignments' && (
                    <button
                        onClick={() => setIsAssignFeedModalOpen(true)}
                        className="flex items-center space-x-2 bg-indigo-600 text-white px-3 py-2 rounded-lg shadow-sm hover:bg-indigo-700 transition-colors text-xs font-bold"
                    >
                        <PlusIcon className="h-4 w-4" />
                        <span>{t('adminPanel.buttons.assignFeed')}</span>
                    </button>
                )}
                {(view === 'farmers' || view === 'products' || view === 'drivers') && (
                    <button
                        onClick={view === 'farmers' ? handleAddFarmer : view === 'products' ? handleAddProduct : handleAddDriver}
                        className="flex items-center space-x-2 bg-blue-600 text-white px-4 py-2 rounded-lg shadow-sm hover:bg-blue-700 transition-colors text-xs font-bold"
                    >
                        <PlusIcon className="h-4 w-4" />
                        <span>
                            {view === 'farmers' ? t('adminPanel.buttons.addFarmer') :
                             view === 'products' ? t('adminPanel.buttons.addProduct') :
                             t('adminPanel.buttons.addDriver')}
                        </span>
                    </button>
                )}
            </div>

            <main className="bg-white rounded-xl border border-gray-200 shadow-sm min-h-[400px] p-1">
                <div className="p-3 h-full">
                    {renderContent()}
                </div>
            </main>

            {/* Modals... */}
            <Modal
                isOpen={isModalOpen && !isDeleting}
                onClose={closeModal}
                title={modalTitle}
            >
                {view === 'farmers' && <FarmerForm onSave={handleSaveFarmer} onCancel={closeModal} farmer={editingFarmer}/>}
                {view === 'products' && <FeedProductForm onSave={handleSaveProduct} onCancel={closeModal} product={editingProduct}/>}
                {view === 'drivers' && <DriverForm onSave={handleSaveDriver} onCancel={closeModal} driver={editingDriver} />}
            </Modal>

            <Modal
                isOpen={isAssignFeedModalOpen}
                onClose={closeModal}
                title={t('adminPanel.modal.assignFeedTitle')}
            >
                <form onSubmit={handleAssignFeed} className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700">{t('adminPanel.form.selectFarmer')}</label>
                        <select
                            className="mt-1 block w-full p-2 border border-gray-300 rounded-md"
                            value={selectedFarmerId}
                            onChange={e => setSelectedFarmerId(Number(e.target.value))}
                            required
                        >
                            <option value="">-- Select --</option>
                            {farmers.map(f => <option key={f.id} value={f.id}>{f.name} ({f.code})</option>)}
                        </select>
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700">{t('adminPanel.form.selectProduct')}</label>
                        <select
                            className="mt-1 block w-full p-2 border border-gray-300 rounded-md"
                            value={selectedProductId}
                            onChange={e => setSelectedProductId(Number(e.target.value))}
                            required
                        >
                            <option value="">-- Select --</option>
                            {products.map(p => <option key={p.id} value={p.id}>{p.name} (₹{p.price})</option>)}
                        </select>
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700">{t('adminPanel.form.quantity')}</label>
                        <input
                            type="number"
                            min="1"
                            className="mt-1 block w-full p-2 border border-gray-300 rounded-md"
                            value={assignQuantity}
                            onChange={e => setAssignQuantity(Math.max(1, parseInt(e.target.value)))}
                            required
                        />
                    </div>
                    <div className="flex justify-end space-x-3 pt-4">
                        <button type="button" onClick={closeModal} className="px-4 py-2 bg-gray-200 rounded-md">{t('adminPanel.buttons.cancel')}</button>
                        <button type="submit" className="px-4 py-2 bg-blue-600 text-white rounded-md">{t('adminPanel.buttons.assignFeed')}</button>
                    </div>
                </form>
            </Modal>

            <Modal
                isOpen={isBulkUpdateModalOpen}
                onClose={() => setIsBulkUpdateModalOpen(false)}
                title={t('adminPanel.modal.bulkUpdateTitle')}
            >
                <BulkUpdateForm
                    onSuccess={() => {
                        setIsBulkUpdateModalOpen(false);
                        loadData();
                    }}
                    onCancel={() => setIsBulkUpdateModalOpen(false)}
                />
            </Modal>

            <MilkImportModal
                isOpen={isMilkImportModalOpen}
                onClose={() => setIsMilkImportModalOpen(false)}
                farmers={farmers}
                currentDriver={currentDriver}
            />

            <Modal
                isOpen={!!isDeleting}
                onClose={closeModal}
                title={t('adminPanel.modal.deleteTitle')}
            >
                <div className="space-y-6">
                    <p>{t('adminPanel.modal.deleteConfirm')}</p>
                     <div className="flex justify-end space-x-3">
                        <button onClick={closeModal} className="px-4 py-2 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300">
                          {t('adminPanel.buttons.cancel')}
                        </button>
                        <button
                            onClick={isDeleting?.type === 'farmers' ? handleDeleteFarmer : isDeleting?.type === 'products' ? handleDeleteProduct : handleDeleteDriver}
                            className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700"
                        >
                          {t('adminPanel.buttons.delete')}
                        </button>
                     </div>
                </div>
            </Modal>

            <IconPickerModal
                isOpen={isIconPickerOpen}
                onClose={() => setIsIconPickerOpen(false)}
                onSelectIcon={handleSelectIcon}
            />

        </div>
    );
};

interface CategoryButtonProps {
    label: string;
    icon: React.FC<{ className?: string }>;
    isActive: boolean;
    onClick: () => void;
}

const CategoryButton: React.FC<CategoryButtonProps> = ({ label, icon: Icon, isActive, onClick }) => (
    <button
        onClick={onClick}
        className={`flex-1 flex items-center justify-center space-x-2 py-3 rounded-lg transition-all duration-200 ${
            isActive
            ? 'bg-gray-900 text-white shadow-md scale-[1.02]'
            : 'text-gray-500 hover:bg-gray-50 hover:text-gray-700'
        }`}
    >
        <Icon className={`h-5 w-5 ${isActive ? 'text-white' : 'text-gray-400'}`} />
        <span className={`text-sm font-medium ${isActive ? 'font-bold' : ''}`}>{label}</span>
    </button>
);

interface TabButtonProps {
    text: string;
    icon: React.FC<React.SVGProps<SVGSVGElement> | { className?: string }>;
    isActive: boolean;
    onClick: () => void;
}
const TabButton: React.FC<TabButtonProps> = ({ text, icon: Icon, isActive, onClick }) => {
    return (
        <button
          onClick={onClick}
          className={`flex flex-col items-center justify-center py-3 px-2 rounded-xl border transition-all duration-200 ${
              isActive
              ? 'bg-blue-50 border-blue-300 text-blue-800 shadow-sm ring-1 ring-blue-200'
              : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50 hover:border-gray-300'
          }`}
        >
            <Icon className={`h-6 w-6 mb-1.5 ${isActive ? 'text-blue-600' : 'text-gray-400'}`} />
            <span className="text-[10px] font-bold text-center leading-tight tracking-wide uppercase">{text}</span>
        </button>
    );
};


export default AdminPanel;
