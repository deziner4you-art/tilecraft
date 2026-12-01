import React, { useState } from 'react';
import { TileProvider } from './context/TileContext';
import TileLayout from './components/TileLayout';
import ProductListing from './screens/ProductListing';
import CartCalculation from './screens/CartCalculation';
import AddProductAdmin from './screens/AddProductAdmin';
import PortalUI from './components/PortalUI';

export default function App() {
  // QR deep link: /?product=<id> opens the calculator for that tile directly
  const deepLinkProduct = new URLSearchParams(window.location.search).get('product');
  const [activeTab, setActiveTab] = useState<'shop' | 'cart' | 'admin'>(deepLinkProduct ? 'cart' : 'shop');
  const [selectedProductId, setSelectedProductId] = useState<string | null>(deepLinkProduct);

  const handleCalculate = (productId: string) => {
    setSelectedProductId(productId);
    setActiveTab('cart');
  };

  return (
    <TileProvider>
      <PortalUI />
      <TileLayout activeTab={activeTab} setActiveTab={setActiveTab}>
        {activeTab === 'shop' && (
          <ProductListing onCalculate={handleCalculate} />
        )}
        {activeTab === 'cart' && (
          <CartCalculation 
            selectedProductId={selectedProductId} 
            onCalculated={() => setActiveTab('cart')} // Stay on cart to show summary
          />
        )}
        {activeTab === 'admin' && (
          <AddProductAdmin />
        )}
      </TileLayout>
    </TileProvider>
  );
}
