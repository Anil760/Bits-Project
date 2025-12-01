import type { Driver } from '../types';

const DRIVER_KEY = 'dairyAppDriver';

export const login = (driver: Driver): void => {
    try {
        sessionStorage.setItem(DRIVER_KEY, JSON.stringify(driver));
    } catch (error) {
        console.error("Failed to save driver to sessionStorage", error);
    }
}

export const logout = (): void => {
    try {
        sessionStorage.removeItem(DRIVER_KEY);
    } catch (error) {
        console.error("Failed to remove driver from sessionStorage", error);
    }
}

export const getCurrentDriver = (): Driver | null => {
    try {
        const driverData = sessionStorage.getItem(DRIVER_KEY);
        return driverData ? JSON.parse(driverData) : null;
    } catch (error) {
        console.error("Failed to get driver from sessionStorage", error);
        return null;
    }
}

export const isAuthenticated = (): boolean => {
    return getCurrentDriver() !== null;
}