import { createRoot } from 'react-dom/client';
import './src/polyfills';
import '@/styles/index.css';
import { ChartView } from '@/app/components/ChartView';
import { AuthProvider } from '@/app/contexts/AuthContext';
import { MarketProvider } from '@/app/contexts/MarketContext';
import { MarketDataProvider } from '@/app/contexts/MarketDataContext';
import { ApexTradingProvider } from '@/app/contexts/TradingContext';
createRoot(document.getElementById('root')!).render(
  <AuthProvider><MarketProvider><MarketDataProvider><ApexTradingProvider>
    <div style={{height:'100dvh',display:'flex',flexDirection:'column'}}><main style={{flex:1,overflow:'auto',minHeight:0}}><ChartView onOpenMenu={() => {}} onNavigate={() => {}} /></main></div>
  </ApexTradingProvider></MarketDataProvider></MarketProvider></AuthProvider>
);
