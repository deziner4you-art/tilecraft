import React, { createContext, useContext, useState, useEffect } from 'react';
import { Product, CartItem, MeasurementUnit, Banner, ShopSettings } from '../tileModuleTypes';
import { generateId } from '../utils/conversions';
import { authHeaders } from '../utils/authFetch';

import { API_URL, withStoreQuery } from '../utils/api';
import { uiToast } from '../utils/ui';

interface TileContextType {
  products: Product[];
  addProduct: (product: Omit<Product, 'id'>) => Promise<string | null>;
  updateProduct: (id: string, product: Omit<Product, 'id'>) => Promise<boolean>;
  deleteProduct: (id: string) => Promise<void>;
  banners: Banner[];
  addBanner: (banner: Omit<Banner, 'id'>) => void;
  updateBanner: (id: string, banner: Omit<Banner, 'id'>) => void;
  deleteBanner: (id: string) => void;
  cart: CartItem[];
  addToCart: (item: CartItem) => void;
  removeFromCart: (id: string) => void;
  clearCart: () => void;
  preferredUnit: MeasurementUnit;
  setPreferredUnit: (unit: MeasurementUnit) => void;
  settings: ShopSettings;
  saveSettings: (s: ShopSettings) => Promise<void>;
  refreshProducts: () => Promise<void>;
}

const TileContext = createContext<TileContextType | undefined>(undefined);

export const TileProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [preferredUnit, setPreferredUnit] = useState<MeasurementUnit>('mm');
  const [settings, setSettings] = useState<ShopSettings>({ shopName: 'TileCraft Pro', whatsappNumber: '', address: '', defaultWastage: '10', publicUrl: '' });

  const refreshProducts = async () => {
    try {
      const r = await fetch(withStoreQuery('/public/products'));
      if (r.ok) setProducts(await r.json());
    } catch (e) { console.error(e); }
  };

  const saveSettings = async (next: ShopSettings) => {
    setSettings(next);
    try {
      await fetch(`${API_URL}/settings`, {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(next)
      });
    } catch (e) { console.error(e); }
  };

  // Load Initial Data
  useEffect(() => {
    // Load local preferences
    try {
      const storedCart = localStorage.getItem('tile_app_cart');
      if (storedCart) setCart(JSON.parse(storedCart));
      const storedUnit = localStorage.getItem('tile_app_unit');
      if (storedUnit) setPreferredUnit(storedUnit as MeasurementUnit);
    } catch (e) {
      console.error('Failed to load from local storage', e);
    }

    // Load from Backend API
    const loadBackendData = async () => {
      try {
        const prodRes = await fetch(withStoreQuery('/public/products'));
        if (prodRes.ok) {
          setProducts(await prodRes.json());
        }

        const setRes = await fetch(withStoreQuery('/settings'));
        if (setRes.ok) {
          setSettings(await setRes.json());
        }
        
        const banRes = await fetch(withStoreQuery('/banners'));
        if (banRes.ok) {
          const fetchedBanners = await banRes.json();
          if (fetchedBanners.length > 0) {
            setBanners(fetchedBanners);
          } else {
            // Default visual banners (in-memory only until owner uploads custom ones)
            setBanners([
              {
                id: 'default-1',
                title: "Premium Marble Collection",
                subtitle: "Elevate your space with our new arrivals.",
                bgColor: "from-blue-600 to-indigo-600",
                image: "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?ixlib=rb-4.0.3&auto=format&fit=crop&w=1200&q=80"
              },
              {
                id: 'default-2',
                title: "Modern Kitchen Tiles",
                subtitle: "Durable, stylish, and easy to clean.",
                bgColor: "from-emerald-600 to-teal-600",
                image: "https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?ixlib=rb-4.0.3&auto=format&fit=crop&w=1200&q=80"
              }
            ]);
          }
        }
      } catch (e) {
        console.error('Failed to load from backend API', e);
      }
    };

    loadBackendData();
  }, []);

  // Products
  const addProduct = async (productData: Omit<Product, 'id'>): Promise<string | null> => {
    const newProduct: Product = { ...productData, id: generateId() };
    try {
      const res = await fetch(`${API_URL}/products`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(newProduct)
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        uiToast(err.error || 'Failed to save product', 'error');
        return null;
      }
      setProducts(prev => [...prev, newProduct]);
      return newProduct.id;
    } catch (e) {
      console.error(e);
      uiToast('Failed to save to backend', 'error');
      return null;
    }
  };

  const updateProduct = async (id: string, productData: Omit<Product, 'id'>): Promise<boolean> => {
    try {
      const res = await fetch(`${API_URL}/products/${id}`, {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(productData)
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        uiToast(err.error || 'Failed to update product', 'error');
        return false;
      }
      setProducts(prev => prev.map(p => p.id === id ? { ...productData, id } : p));
      return true;
    } catch (e) {
      console.error(e);
      return false;
    }
  };

  const deleteProduct = async (id: string) => {
    setProducts(products.filter(p => p.id !== id));
    // Remove from local cart if exists
    const updatedCart = cart.filter(item => item.product.id !== id);
    if (updatedCart.length !== cart.length) {
      setCart(updatedCart);
      localStorage.setItem('tile_app_cart', JSON.stringify(updatedCart));
    }

    try {
      await fetch(`${API_URL}/products/${id}`, { method: 'DELETE', headers: authHeaders() });
    } catch (e) {
      console.error(e);
    }
  };

  // Banners
  const addBanner = async (bannerData: Omit<Banner, 'id'>) => {
    const newBanner: Banner = { ...bannerData, id: generateId() };
    setBanners([...banners, newBanner]);
    try {
      await fetch(`${API_URL}/banners`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(newBanner)
      });
    } catch (e) {
      console.error(e);
    }
  };

  const updateBanner = async (id: string, bannerData: Omit<Banner, 'id'>) => {
    setBanners(banners.map(b => b.id === id ? { ...bannerData, id } : b));
    try {
      await fetch(`${API_URL}/banners/${id}`, {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(bannerData)
      });
    } catch (e) {
      console.error(e);
    }
  };

  const deleteBanner = async (id: string) => {
    setBanners(banners.filter(b => b.id !== id));
    try {
      await fetch(`${API_URL}/banners/${id}`, { method: 'DELETE', headers: authHeaders() });
    } catch (e) {
      console.error(e);
    }
  };

  // Cart & Local Settings (Still Local for now until POS Phase 3 is implemented)
  const addToCart = (item: CartItem) => {
    const itemToSave = { ...item, product: { ...item.product, imageUrl: '' } };
    const updated = [...cart, itemToSave];
    setCart(updated);
    try { localStorage.setItem('tile_app_cart', JSON.stringify(updated)); } catch (e) {}
  };

  const removeFromCart = (id: string) => {
    const updated = cart.filter(item => item.id !== id);
    setCart(updated);
    try { localStorage.setItem('tile_app_cart', JSON.stringify(updated)); } catch (e) {}
  };

  const clearCart = () => {
    setCart([]);
    try { localStorage.setItem('tile_app_cart', '[]'); } catch (e) {}
  };

  const handleSetPreferredUnit = (unit: MeasurementUnit) => {
    setPreferredUnit(unit);
    localStorage.setItem('tile_app_unit', unit);
  };

  return (
    <TileContext.Provider value={{ products, addProduct, updateProduct, deleteProduct, banners, addBanner, updateBanner, deleteBanner, cart, addToCart, removeFromCart, clearCart, preferredUnit, setPreferredUnit: handleSetPreferredUnit, settings, saveSettings, refreshProducts }}>
      {children}
    </TileContext.Provider>
  );
};

export const useTileContext = () => {
  const context = useContext(TileContext);
  if (!context) throw new Error('useTileContext must be used within a TileProvider');
  return context;
};
