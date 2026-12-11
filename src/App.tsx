/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import AdminLoginPage from './pages/AdminLoginPage';
import AdminPage from './pages/AdminPage';
import ArticlePage from './pages/ArticlePage';
import BlogPage from './pages/BlogPage';
import CataloguePage from './pages/CataloguePage';
import ConfigurateurPage from './pages/ConfigurateurPage';
import ConfirmationPage from './pages/ConfirmationPage';
import ConnexionPage from './pages/ConnexionPage';
import ContactPage from './pages/ContactPage';
import EspaceClientPage from './pages/EspaceClientPage';
import HomePage from './pages/HomePage';
import PanierPage from './pages/PanierPage';
import ProductPage from './pages/ProductPage';

function ScrollToTop() {
  const { pathname, search } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname, search]);
  return null;
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <ScrollToTop />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/index.html" element={<Navigate to="/" replace />} />

          <Route path="/catalogue" element={<CataloguePage />} />
          <Route path="/catalogue.html" element={<CataloguePage />} />

          <Route path="/produit" element={<ProductPage />} />
          <Route path="/produit.html" element={<ProductPage />} />

          <Route path="/commande-sur-mesure" element={<ConfigurateurPage />} />
          <Route path="/commande-sur-mesure.html" element={<ConfigurateurPage />} />

          <Route path="/panier" element={<PanierPage />} />
          <Route path="/panier.html" element={<PanierPage />} />

          <Route path="/confirmation" element={<ConfirmationPage />} />
          <Route path="/confirmation.html" element={<ConfirmationPage />} />

          <Route path="/espace-client" element={<EspaceClientPage />} />
          <Route path="/espace-client.html" element={<EspaceClientPage />} />

          <Route path="/connexion" element={<ConnexionPage />} />
          <Route path="/connexion.html" element={<ConnexionPage />} />

          <Route path="/blog" element={<BlogPage />} />
          <Route path="/blog.html" element={<BlogPage />} />

          <Route path="/article" element={<ArticlePage />} />
          <Route path="/article.html" element={<ArticlePage />} />

          <Route path="/contact" element={<ContactPage />} />
          <Route path="/contact.html" element={<ContactPage />} />

          <Route path="/admin-login" element={<AdminLoginPage />} />
          <Route path="/admin-login.html" element={<AdminLoginPage />} />

          <Route path="/admin" element={<AdminPage />} />
          <Route path="/admin.html" element={<AdminPage />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}
