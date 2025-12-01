import React, { createContext, useContext, useState, useCallback, ReactNode, useMemo, useEffect } from 'react';
import { ICON_MAP } from '../components/icons/Icons';
import type { FC } from 'react';
import { useAuth } from './useAuth';
import { updateDriver } from '../services/apiService';

const DEFAULT_ICON_CONFIG = {
    home: 'HomeIcon',
    milk: 'MilkIcon',
    quality: 'BeakerIcon',
    feed: 'FeedIcon',
    admin: 'Cog6ToothIcon',
    sync: 'SyncIcon',
    user: 'UserIcon',
    checkCircle: 'CheckCircleIcon',
    list: 'ListIcon',
    map: 'MapIcon',
    chevronRight: 'ChevronRightIcon',
    language: 'GlobeAltIcon',
    settings: 'WrenchScrewdriverIcon',
    customize: 'PaintBrushIcon',
    notifications: 'BellIcon',
    security: 'LockClosedIcon',
    findByCode: 'MagnifyingGlassIcon',
};

type IconConfig = typeof DEFAULT_ICON_CONFIG;
type IconKey = keyof IconConfig;

interface IconContextType {
    iconConfig: IconConfig;
    getIcon: (key: IconKey) => FC<{ className?: string }>;
    setIcon: (key: IconKey, iconName: string) => Promise<void>;
}

const IconContext = createContext<IconContextType | undefined>(undefined);

export const IconProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const { driver, updateDriver: updateAuthDriver } = useAuth();
    const [iconConfig, setIconConfig] = useState<IconConfig>(() => ({
        ...DEFAULT_ICON_CONFIG,
        ...(driver?.icon_config || {})
    }));

    useEffect(() => {
        // Sync icon config when driver logs in or out
        setIconConfig({ ...DEFAULT_ICON_CONFIG, ...(driver?.icon_config || {}) });
    }, [driver]);

    const setIcon = useCallback(async (key: IconKey, iconName: string) => {
        const newConfig = { ...iconConfig, [key]: iconName };
        setIconConfig(newConfig); // Update UI immediately

        if (driver) {
            const originalConfig = driver.icon_config;
            updateAuthDriver({ icon_config: newConfig }); // Update session immediately
            try {
                await updateDriver(driver.id, { icon_config: newConfig }); // Persist to DB
            } catch (error) {
                console.error("Failed to save icon config:", error);
                // Revert on failure
                updateAuthDriver({ icon_config: originalConfig });
                setIconConfig({ ...DEFAULT_ICON_CONFIG, ...(originalConfig || {}) });
            }
        }
    }, [iconConfig, driver, updateAuthDriver]);

    const getIcon = useCallback((key: IconKey): FC<{ className?: string }> => {
        const iconName = iconConfig[key] || DEFAULT_ICON_CONFIG[key];

        if (iconName.startsWith('data:image/')) {
            return (props: { className?: string }) => <img src={iconName} alt={`${key} icon`} {...props} />;
        }

        return ICON_MAP[iconName] || ICON_MAP[DEFAULT_ICON_CONFIG[key]];
    }, [iconConfig]);

    const value = useMemo(() => ({ iconConfig, getIcon, setIcon }), [iconConfig, getIcon, setIcon]);

    return (
        <IconContext.Provider value={value}>
            {children}
        </IconContext.Provider>
    );
};

export const useIcons = () => {
    const context = useContext(IconContext);
    if (context === undefined) {
        throw new Error('useIcons must be used within an IconProvider');
    }
    return context;
};