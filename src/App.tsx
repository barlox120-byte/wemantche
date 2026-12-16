/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { trackPageView } from './lib/analytics';
import { Auth } from './lib/auth';
import { warmSiteImages } from './lib/prefetch';
import HomePage from './pages/HomePage';

const AdminLoginPage = lazy(() => import('./pages/AdminLoginPage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));
const ArticlePage = lazy(() => import('./pages/ArticlePage'));
const BlogPage = lazy(() => import('./pages/BlogPage'));
const CataloguePage = lazy(() => import('./pages/CataloguePage'));
const ConfidentialitePage = lazy(() => import('./pages/ConfidentialitePage'));
const ConfigurateurPage = lazy(() => import('./pages/ConfigurateurPage'));
const ConfirmationPage = lazy(() => import('./pages/ConfirmationPage'));
const ConnexionPage = lazy(() => import('./pages/ConnexionPage'));
const ContactPage = lazy(() => import('./pages/ContactPage'));
const EspaceClientPage = lazy(() => import('./pages/EspaceClientPage'));
const EspaceRedacteurPage = lazy(() => import('./pages/EspaceRedacteurPage'));
const MentionsLegalesPage = lazy(() => import('./pages/MentionsLegalesPage'));
const PanierPage = lazy(() => import('./pages/PanierPage'));
const ProductPage = lazy(() => import('./pages/ProductPage'));

function PageLoader() {
  return (
    <div
      style={{
        minHeight: '65vh',
        display: 'grid',
        placeItems: 'center',
        padding: '48px 20px',
        background: 'transparent'
      }}
      aria-busy="true"
      aria-label="Chargement de la page"
    >
      <div
        style={{
          width: 34,
          height: 34,
          borderRadius: '999px',
          border: '3px solid rgba(44, 120, 239, 0.16)',
          borderTopColor: '#2c78ef',
          animation: 'spin 0.7s linear infinite'
        }}
      />
    </div>
  );
}

function ScrollToTop() {
  const { pathname, search } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    const timer = window.setTimeout(() => {
      void trackPageView(pathname, search);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [pathname, search]);
  return null;
}

export default function App() {
  useEffect(() => {
    warmSiteImages();
    void Auth.restoreSession();
  }, []);

  return (
    <AppProvider>
      <BrowserRouter>
        <ScrollToTop />
        <Suspense fallback={<PageLoader />}>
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

            <Route path="/espace-redacteur" element={<EspaceRedacteurPage />} />
            <Route path="/espace-redacteur.html" element={<EspaceRedacteurPage />} />

            <Route path="/connexion" element={<ConnexionPage />} />
            <Route path="/connexion.html" element={<ConnexionPage />} />

            <Route path="/blog" element={<BlogPage />} />
            <Route path="/blog.html" element={<BlogPage />} />

            <Route path="/article" element={<ArticlePage />} />
            <Route path="/article.html" element={<ArticlePage />} />

            <Route path="/contact" element={<ContactPage />} />
            <Route path="/contact.html" element={<ContactPage />} />

            <Route path="/confidentialite" element={<ConfidentialitePage />} />
            <Route path="/confidentialite.html" element={<ConfidentialitePage />} />

            <Route path="/mentions-legales" element={<MentionsLegalesPage />} />
            <Route path="/mentions-legales.html" element={<MentionsLegalesPage />} />

            <Route path="/a-propos" element={<Navigate to="/mentions-legales" replace />} />

            <Route path="/admin-login" element={<AdminLoginPage />} />
            <Route path="/admin-login.html" element={<AdminLoginPage />} />

            <Route path="/admin" element={<AdminPage />} />
            <Route path="/admin.html" element={<AdminPage />} />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AppProvider>
  );
}
