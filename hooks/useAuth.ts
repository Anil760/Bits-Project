import React, { createContext, useState, useContext, ReactNode, useCallback } from 'react';
import type { Driver } from '../types';
import { getCurrentDriver as storageGet, login as storageLogin, logout as storageLogout } from '../services/authService';

interface AuthContextType {
    driver: Driver | null;
    login: (driver: Driver) => void;
    logout: () => void;
    updateDriver: (updates: Partial<Driver>) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [driver, setDriver] = useState<Driver | null>(storageGet());

    const login = useCallback((driverData: Driver) => {
        storageLogin(driverData);
        setDriver(driverData);
    }, []);

    const logout = useCallback(() => {
        storageLogout();
        setDriver(null);
    }, []);

    const updateDriver = useCallback((updates: Partial<Driver>) => {
        setDriver(prevDriver => {
            if (!prevDriver) return null;
            const newDriver = { ...prevDriver, ...updates };
            storageLogin(newDriver); // Overwrite the session storage with updated data
            return newDriver;
        });
    }, []);

    // FIX: Replaced JSX with React.createElement to avoid JSX parsing errors in a .ts file.
    return React.createElement(
        AuthContext.Provider,
        { value: { driver, login, logout, updateDriver } },
        children
    );
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};
