import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chart } from 'chart.js';
import {
  computeTrafficAnalytics,
  countryCodeToFlag,
  type TrafficRange
} from '../../lib/metrics';
import type { SiteVisit } from '../../types';

interface DashboardRealtimeTrafficProps {
  visits: SiteVisit[];
  range: TrafficRange;
  onRangeChange: (next: TrafficRange) => void;
  liveEnabled: boolean;
  onToggleLive: () => void;
  onRefreshVisits: () => void;
  refreshingVisits: boolean;
  lastUpdatedAt: number;
  onOpenFullAnalytics: () => void;
}

function fmtShortTime(ts?: number): string {
  if (!ts) return '—';
  try {
    return new Date(ts).toLocaleString('fr-FR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  } catch {
    return '—';
  }
}

export function DashboardRealtimeTraffic({
  visits,
  range,
  onRangeChange,
  liveEnabled,
  onToggleLive,
  onRefreshVisits,
  refreshingVisits,
  lastUpdatedAt,
  onOpenFullAnalytics
}: DashboardRealtimeTrafficProps) {
  const [selectedCountry, setSelectedCountry] = useState<string>('');
  const [selectedPage, setSelectedPage] = useState<string>('');
  const [timelineMode, setTimelineMode] = useState<'line' | 'bar'>('line');
  const [countryChartMode, setCountryChartMode] = useState<'bar' | 'doughnut'>('bar');
  const [detailTab, setDetailTab] = useState<'countries' | 'pages' | 'live'>('countries');

  const timelineCanvasRef = useRef<HTMLCanvasElement>(null);
  const countriesCanvasRef = useRef<HTMLCanvasElement>(null);
  const pagesCanvasRef = useRef<HTMLCanvasElement>(null);

  // Overall stats for period (used to list selectable countries & pages)
  const baseStats = useMemo(() => computeTrafficAnalytics(visits, range), [visits, range]);

  // Cross-filtered visits when a country or page is selected
  const filteredVisits = useMemo(() => {
    if (!selectedCountry && !selectedPage) return visits;
    return visits.filter(v => {
      if (selectedCountry && ((v.country || '').trim() || 'Non déterminé') !== selectedCountry) {
        return false;
      }
      if (selectedPage && ((v.path || '/').trim() || '/') !== selectedPage) {
        return false;
      }
      return true;
    });
  }, [visits, selectedCountry, selectedPage]);

  const activeStats = useMemo(
    () => computeTrafficAnalytics(filteredVisits, range),
    [filteredVisits, range]
  );

  // If selected filter has zero items after range change, clear gracefully
  useEffect(() => {
    if (selectedCountry && !baseStats.countries.some(c => c.country === selectedCountry)) {
      setSelectedCountry('');
    }
    if (selectedPage && !baseStats.pages.some(p => p.path === selectedPage)) {
      setSelectedPage('');
    }
  }, [baseStats, selectedCountry, selectedPage]);

  // Render the 3 interactive charts: Timeline, Countries, Pages
  useEffect(() => {
    const charts: Chart[] = [];
    const gridColor = 'rgba(15,23,42,.06)';

    // 1. Timeline Chart (views & unique visitors)
    if (activeStats.totalViews > 0 && timelineCanvasRef.current) {
      const ctx = timelineCanvasRef.current.getContext('2d');
      let areaFill: CanvasGradient | string = 'rgba(2, 132, 199, 0.14)';
      if (ctx && timelineMode === 'line') {
        const grad = ctx.createLinearGradient(0, 0, 0, 220);
        grad.addColorStop(0, 'rgba(2, 132, 199, 0.28)');
        grad.addColorStop(1, 'rgba(2, 132, 199, 0.01)');
        areaFill = grad;
      }

      charts.push(
        new Chart(timelineCanvasRef.current, {
          type: timelineMode,
          data: {
            labels: activeStats.timeline.labels,
            datasets:
              timelineMode === 'line'
                ? [
                    {
                      label: 'Consultations (vues)',
                      data: activeStats.timeline.views,
                      borderColor: '#0284c7',
                      backgroundColor: areaFill,
                      borderWidth: 2.5,
                      fill: true,
                      tension: 0.35,
                      pointRadius: 3,
                      pointHoverRadius: 5,
                      pointBackgroundColor: '#0284c7'
                    },
                    {
                      label: 'Visiteurs uniques',
                      data: activeStats.timeline.visitors,
                      borderColor: '#0f172a',
                      backgroundColor: 'rgba(15, 23, 42, 0.06)',
                      borderWidth: 2,
                      borderDash: [4, 4],
                      fill: false,
                      tension: 0.35,
                      pointRadius: 2.5,
                      pointHoverRadius: 4,
                      pointBackgroundColor: '#0f172a'
                    }
                  ]
                : [
                    {
                      label: 'Consultations (vues)',
                      data: activeStats.timeline.views,
                      backgroundColor: '#0284c7',
                      borderRadius: 6,
                      barPercentage: 0.65,
                      categoryPercentage: 0.8
                    },
                    {
                      label: 'Visiteurs uniques',
                      data: activeStats.timeline.visitors,
                      backgroundColor: '#0f172a',
                      borderRadius: 6,
                      barPercentage: 0.65,
                      categoryPercentage: 0.8
                    }
                  ]
          },
          options: {
            animation: false,
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
              legend: {
                position: 'top',
                align: 'end',
                labels: { boxWidth: 10, font: { size: 11 } }
              }
            },
            scales: {
              y: {
                beginAtZero: true,
                ticks: { precision: 0 },
                border: { display: false },
                grid: { color: gridColor }
              },
              x: {
                border: { display: false },
                grid: { display: false }
              }
            }
          }
        })
      );
    }

    // 2. Countries Chart (interactive click to cross-filter)
    const countryRows = (selectedPage ? activeStats.countries : baseStats.countries).slice(0, 7);
    if (countryRows.length > 0 && countriesCanvasRef.current) {
      if (countryChartMode === 'doughnut') {
        charts.push(
          new Chart(countriesCanvasRef.current, {
            type: 'doughnut',
            data: {
              labels: countryRows.map(c => `${c.flag} ${c.country}`),
              datasets: [
                {
                  data: countryRows.map(c => c.views),
                  backgroundColor: ['#0284c7', '#0f172a', '#10b981', '#f59e0b', '#6366f1', '#ec4899', '#64748b']
                }
              ]
            },
            options: {
              animation: false,
              responsive: true,
              maintainAspectRatio: false,
              onClick: (_evt, elements) => {
                if (!elements.length) return;
                const row = countryRows[elements[0].index];
                if (row) {
                  setSelectedCountry(prev => (prev === row.country ? '' : row.country));
                }
              },
              plugins: {
                legend: {
                  position: 'bottom',
                  labels: { boxWidth: 11, font: { size: 11 } }
                }
              }
            }
          })
        );
      } else {
        charts.push(
          new Chart(countriesCanvasRef.current, {
            type: 'bar',
            data: {
              labels: countryRows.map(c => `${c.flag} ${c.country}`),
              datasets: [
                {
                  label: 'Pages vues',
                  data: countryRows.map(c => c.views),
                  backgroundColor: countryRows.map(c =>
                    selectedCountry === c.country ? '#0f172a' : '#0284c7'
                  ),
                  borderRadius: 6,
                  barPercentage: 0.72
                },
                {
                  label: 'Visiteurs uniques',
                  data: countryRows.map(c => c.visitors),
                  backgroundColor: '#94a3b8',
                  borderRadius: 6,
                  barPercentage: 0.72
                }
              ]
            },
            options: {
              animation: false,
              indexAxis: 'y',
              responsive: true,
              maintainAspectRatio: false,
              onClick: (_evt, elements) => {
                if (!elements.length) return;
                const row = countryRows[elements[0].index];
                if (row) {
                  setSelectedCountry(prev => (prev === row.country ? '' : row.country));
                }
              },
              plugins: {
                legend: {
                  position: 'top',
                  align: 'end',
                  labels: { boxWidth: 10, font: { size: 11 } }
                }
              },
              scales: {
                x: {
                  beginAtZero: true,
                  ticks: { precision: 0 },
                  border: { display: false },
                  grid: { color: gridColor }
                },
                y: {
                  border: { display: false },
                  grid: { display: false }
                }
              }
            }
          })
        );
      }
    }

    // 3. Top Consulted Pages Chart (interactive click to cross-filter)
    const pageRows = activeStats.pages.slice(0, 7);
    if (pageRows.length > 0 && pagesCanvasRef.current) {
      charts.push(
        new Chart(pagesCanvasRef.current, {
          type: 'bar',
          data: {
            labels: pageRows.map(p => (p.path.length > 26 ? `${p.path.slice(0, 24)}…` : p.path)),
            datasets: [
              {
                label: 'Consultations',
                data: pageRows.map(p => p.views),
                backgroundColor: pageRows.map(p => (selectedPage === p.path ? '#0f172a' : '#10b981')),
                borderRadius: 6,
                barPercentage: 0.72
              },
              {
                label: 'Visiteurs',
                data: pageRows.map(p => p.visitors),
                backgroundColor: '#cbd5e1',
                borderRadius: 6,
                barPercentage: 0.72
              }
            ]
          },
          options: {
            animation: false,
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            onClick: (_evt, elements) => {
              if (!elements.length) return;
              const row = pageRows[elements[0].index];
              if (row) {
                setSelectedPage(prev => (prev === row.path ? '' : row.path));
              }
            },
            plugins: {
              legend: {
                position: 'top',
                align: 'end',
                labels: { boxWidth: 10, font: { size: 11 } }
              }
            },
            scales: {
              x: {
                beginAtZero: true,
                ticks: { precision: 0 },
                border: { display: false },
                grid: { color: gridColor }
              },
              y: {
                border: { display: false },
                grid: { display: false }
              }
            }
          }
        })
      );
    }

    return () => {
      charts.forEach(c => c.destroy());
    };
  }, [activeStats, baseStats.countries, timelineMode, countryChartMode, selectedCountry, selectedPage]);

  return (
    <section className="adm-panel" aria-label="Suivi en temps réel des consultations par pays et par page">
      {/* Header + Controls */}
      <div className="adm-panel-head" style={{ borderBottom: '1px solid #f1f5f9', paddingBottom: 12 }}>
        <div>
          <h2>
            <i className="fa-solid fa-earth-africa" /> Consultations par pays &amp; par page en temps réel
          </h2>
          <p className="adm-panel-sub">
            Cliquez sur un pays ou une page dans les graphiques ou tableaux pour croiser les statistiques ·{' '}
            {lastUpdatedAt ? `Mis à jour à ${new Date(lastUpdatedAt).toLocaleTimeString('fr-FR')}` : ''}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div className="dash-seg" role="group" aria-label="Période des consultations">
            {(
              [
                ['24h', '24h'],
                ['7j', '7 j'],
                ['30j', '30 j'],
                ['all', 'Tout']
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                className={`dash-seg-btn ${range === val ? 'is-active' : ''}`}
                onClick={() => onRangeChange(val)}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="adm-secondary-btn"
            onClick={onToggleLive}
            title="Activer ou suspendre l'actualisation automatique toutes les 10 secondes"
            style={
              liveEnabled
                ? { borderColor: '#10b981', background: '#ecfdf5', color: '#047857' }
                : undefined
            }
          >
            <i className={`fa-solid ${liveEnabled ? 'fa-tower-broadcast' : 'fa-pause'}`} />
            {liveEnabled ? 'Temps réel actif' : 'Temps réel en pause'}
          </button>

          <button
            type="button"
            className="adm-secondary-btn"
            onClick={onRefreshVisits}
            disabled={refreshingVisits}
            aria-label="Rafraîchir les visites"
          >
            <i className={`fa-solid fa-rotate ${refreshingVisits ? 'fa-spin' : ''}`} />
          </button>

          <button type="button" className="dash-link-btn" onClick={onOpenFullAnalytics}>
            Rapport complet <i className="fa-solid fa-chevron-right" />
          </button>
        </div>
      </div>

      {/* Interactive Filter Bar (Country / Page selectors + Active filter reset) */}
      {(baseStats.countries.length > 0 || baseStats.pages.length > 0) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <select
            className="form-select dash-filter-select"
            style={{ minHeight: 34, padding: '5px 10px', fontSize: '.8rem', minWidth: 185 }}
            aria-label="Filtrer par pays"
            value={selectedCountry}
            onChange={e => setSelectedCountry(e.target.value)}
          >
            <option value="">Tous les pays ({baseStats.countries.length})</option>
            {baseStats.countries.map(c => (
              <option key={`${c.country_code}-${c.country}`} value={c.country}>
                {c.flag} {c.country} ({c.views})
              </option>
            ))}
          </select>

          <select
            className="form-select dash-filter-select"
            style={{ minHeight: 34, padding: '5px 10px', fontSize: '.8rem', minWidth: 210, maxWidth: 300 }}
            aria-label="Filtrer par page consultée"
            value={selectedPage}
            onChange={e => setSelectedPage(e.target.value)}
          >
            <option value="">Toutes les pages ({baseStats.pages.length})</option>
            {baseStats.pages.map(p => (
              <option key={p.path} value={p.path}>
                {p.path} ({p.views})
              </option>
            ))}
          </select>

          {(selectedCountry || selectedPage) && (
            <button
              type="button"
              className="adm-secondary-btn"
              style={{ minHeight: 32, padding: '4px 10px', fontSize: '.76rem' }}
              onClick={() => {
                setSelectedCountry('');
                setSelectedPage('');
              }}
            >
              <i className="fa-solid fa-xmark" /> Réinitialiser le filtre
            </button>
          )}
        </div>
      )}

      {/* 4 Mini KPI Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))',
          gap: 10
        }}
      >
        <div style={{ padding: '11px 14px', borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
          <div style={{ fontSize: '.74rem', color: '#64748b', fontWeight: 600 }}>Consultations</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>
            {activeStats.totalViews}
          </div>
          <div style={{ fontSize: '.72rem', color: '#64748b' }}>
            {activeStats.avgPagesPerSession} page(s) / session
          </div>
        </div>

        <div style={{ padding: '11px 14px', borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
          <div style={{ fontSize: '.74rem', color: '#64748b', fontWeight: 600 }}>Visiteurs uniques</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>
            {activeStats.uniqueVisitors}
          </div>
          <div style={{ fontSize: '.72rem', color: '#64748b' }}>
            {activeStats.uniqueSessions} session(s)
          </div>
        </div>

        <div style={{ padding: '11px 14px', borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
          <div style={{ fontSize: '.74rem', color: '#64748b', fontWeight: 600 }}>Pays actifs</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0284c7', fontVariantNumeric: 'tabular-nums' }}>
            {activeStats.countriesCount}
          </div>
          <div style={{ fontSize: '.72rem', color: '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {activeStats.countries[0]
              ? `${activeStats.countries[0].flag} ${activeStats.countries[0].country} (${activeStats.countries[0].share}%)`
              : 'Aucun pays'}
          </div>
        </div>

        <div style={{ padding: '11px 14px', borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
          <div style={{ fontSize: '.74rem', color: '#64748b', fontWeight: 600 }}>Pages distinctes</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>
            {activeStats.pagesCount}
          </div>
          <div style={{ fontSize: '.72rem', color: '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {activeStats.pages[0] ? `Top : ${activeStats.pages[0].path}` : 'Aucune page'}
          </div>
        </div>
      </div>

      {/* Main Timeline Chart */}
      <div style={{ padding: '14px 16px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#ffffff' }}>
        <div className="adm-panel-head" style={{ marginBottom: 10 }}>
          <div>
            <h3>
              <i className="fa-solid fa-chart-line" /> Courbe de fréquentation ({range === '24h' ? 'par tranches de 2 h' : 'par jour'})
            </h3>
            <p className="adm-panel-sub">
              {selectedCountry ? `Pays filtré : ${selectedCountry}` : 'Tous les pays'}
              {selectedPage ? ` · Page : ${selectedPage}` : ''}
            </p>
          </div>
          <div className="dash-seg" role="group" aria-label="Style du graphique chronologique">
            <button
              type="button"
              className={`dash-seg-btn ${timelineMode === 'line' ? 'is-active' : ''}`}
              onClick={() => setTimelineMode('line')}
            >
              Courbe
            </button>
            <button
              type="button"
              className={`dash-seg-btn ${timelineMode === 'bar' ? 'is-active' : ''}`}
              onClick={() => setTimelineMode('bar')}
            >
              Barres
            </button>
          </div>
        </div>
        <div className="dash-chart-box" style={{ height: 220 }}>
          {activeStats.totalViews > 0 ? (
            <canvas ref={timelineCanvasRef} />
          ) : (
            <div className="dash-chart-empty">
              <p>Aucune consultation enregistrée sur cette période et ce filtre.</p>
            </div>
          )}
        </div>
      </div>

      {/* 2 Detailed Interactive Charts: Countries + Consulted Pages */}
      <div className="adm-split-ops">
        <div style={{ padding: '14px 16px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#ffffff' }}>
          <div className="adm-panel-head" style={{ marginBottom: 10 }}>
            <div>
              <h3>
                <i className="fa-solid fa-flag" /> Consultations par pays
              </h3>
              <p className="adm-panel-sub">Cliquez sur une barre ou un secteur pour filtrer</p>
            </div>
            <div className="dash-seg" role="group" aria-label="Style du graphique des pays">
              <button
                type="button"
                className={`dash-seg-btn ${countryChartMode === 'bar' ? 'is-active' : ''}`}
                onClick={() => setCountryChartMode('bar')}
              >
                Barres
              </button>
              <button
                type="button"
                className={`dash-seg-btn ${countryChartMode === 'doughnut' ? 'is-active' : ''}`}
                onClick={() => setCountryChartMode('doughnut')}
              >
                Secteurs
              </button>
            </div>
          </div>
          <div className="dash-chart-box" style={{ height: 240 }}>
            {(selectedPage ? activeStats.countries : baseStats.countries).length > 0 ? (
              <canvas ref={countriesCanvasRef} />
            ) : (
              <div className="dash-chart-empty">
                <p>En attente de données géographiques.</p>
              </div>
            )}
          </div>
        </div>

        <div style={{ padding: '14px 16px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#ffffff' }}>
          <div className="adm-panel-head" style={{ marginBottom: 10 }}>
            <div>
              <h3>
                <i className="fa-solid fa-layer-group" /> Consultations par page
              </h3>
              <p className="adm-panel-sub">Pages les plus consultées (cliquez pour filtrer)</p>
            </div>
          </div>
          <div className="dash-chart-box" style={{ height: 240 }}>
            {activeStats.pages.length > 0 ? (
              <canvas ref={pagesCanvasRef} />
            ) : (
              <div className="dash-chart-empty">
                <p>Aucune page consultée sur ces critères.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Detailed Interactive Drill-Down Table (Pays / Pages / Flux en direct) */}
      <div style={{ borderRadius: 8, border: '1px solid #e2e8f0', background: '#ffffff', padding: '14px 16px' }}>
        <div className="adm-panel-head" style={{ marginBottom: 10 }}>
          <div className="dash-seg" role="tablist" aria-label="Détail des consultations">
            <button
              type="button"
              role="tab"
              aria-selected={detailTab === 'countries'}
              className={`dash-seg-btn ${detailTab === 'countries' ? 'is-active' : ''}`}
              onClick={() => setDetailTab('countries')}
            >
              Pays ({activeStats.countries.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={detailTab === 'pages'}
              className={`dash-seg-btn ${detailTab === 'pages' ? 'is-active' : ''}`}
              onClick={() => setDetailTab('pages')}
            >
              Pages ({activeStats.pages.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={detailTab === 'live'}
              className={`dash-seg-btn ${detailTab === 'live' ? 'is-active' : ''}`}
              onClick={() => setDetailTab('live')}
            >
              Flux en direct ({activeStats.recentVisits.length})
            </button>
          </div>
        </div>

        {detailTab === 'countries' ? (
          activeStats.countries.length ? (
            <div style={{ overflowX: 'auto' }}>
              <table className="adm-compact-table">
                <thead>
                  <tr>
                    <th>Pays</th>
                    <th>Ville principale</th>
                    <th style={{ textAlign: 'right' }}>Visiteurs uniques</th>
                    <th style={{ textAlign: 'right' }}>Pages vues</th>
                    <th style={{ width: 130 }}>Part</th>
                  </tr>
                </thead>
                <tbody>
                  {activeStats.countries.slice(0, 10).map(c => {
                    const isSelected = selectedCountry === c.country;
                    return (
                      <tr
                        key={`${c.country_code}-${c.country}`}
                        onClick={() => setSelectedCountry(prev => (prev === c.country ? '' : c.country))}
                        style={{ cursor: 'pointer', background: isSelected ? '#f0f9ff' : undefined }}
                      >
                        <td>
                          <span style={{ marginRight: 6 }}>{c.flag}</span>
                          <strong>{c.country}</strong>
                        </td>
                        <td style={{ color: '#64748b' }}>{c.topCity || '—'}</td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{c.visitors}</td>
                        <td style={{ textAlign: 'right', fontWeight: 700 }}>{c.views}</td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <div style={{ flex: 1, height: 6, borderRadius: 999, background: '#f1f5f9', overflow: 'hidden' }}>
                              <div
                                style={{
                                  width: `${Math.max(5, Math.min(100, c.share))}%`,
                                  height: '100%',
                                  background: '#0284c7',
                                  borderRadius: 999
                                }}
                              />
                            </div>
                            <span style={{ fontSize: '.74rem', color: '#475569', minWidth: 38, textAlign: 'right' }}>
                              {c.share}%
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="adm-panel-sub">Aucun pays enregistré pour le moment.</p>
          )
        ) : detailTab === 'pages' ? (
          activeStats.pages.length ? (
            <div style={{ overflowX: 'auto' }}>
              <table className="adm-compact-table">
                <thead>
                  <tr>
                    <th>Page consultée</th>
                    <th style={{ textAlign: 'right' }}>Visiteurs</th>
                    <th style={{ textAlign: 'right' }}>Vues</th>
                    <th style={{ width: 130 }}>Part</th>
                    <th style={{ textAlign: 'right' }}>Dernière visite</th>
                  </tr>
                </thead>
                <tbody>
                  {activeStats.pages.slice(0, 12).map(p => {
                    const isSelected = selectedPage === p.path;
                    return (
                      <tr
                        key={p.path}
                        onClick={() => setSelectedPage(prev => (prev === p.path ? '' : p.path))}
                        style={{ cursor: 'pointer', background: isSelected ? '#ecfdf5' : undefined }}
                      >
                        <td style={{ maxWidth: 280 }}>
                          <div style={{ fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {p.title || p.path}
                          </div>
                          <div style={{ fontSize: '.73rem', color: '#0284c7' }}>{p.path}</div>
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{p.visitors}</td>
                        <td style={{ textAlign: 'right', fontWeight: 700 }}>{p.views}</td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <div style={{ flex: 1, height: 6, borderRadius: 999, background: '#f1f5f9', overflow: 'hidden' }}>
                              <div
                                style={{
                                  width: `${Math.max(5, Math.min(100, p.share))}%`,
                                  height: '100%',
                                  background: '#10b981',
                                  borderRadius: 999
                                }}
                              />
                            </div>
                            <span style={{ fontSize: '.74rem', color: '#475569', minWidth: 38, textAlign: 'right' }}>
                              {p.share}%
                            </span>
                          </div>
                        </td>
                        <td style={{ textAlign: 'right', fontSize: '.75rem', color: '#64748b', whiteSpace: 'nowrap' }}>
                          {fmtShortTime(p.lastVisited)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="adm-panel-sub">Aucune page consultée enregistrée pour le moment.</p>
          )
        ) : activeStats.recentVisits.length ? (
          <div style={{ overflowX: 'auto' }}>
            <table className="adm-compact-table">
              <thead>
                <tr>
                  <th>Heure</th>
                  <th>Pays &amp; ville</th>
                  <th>Page</th>
                  <th>Appareil</th>
                  <th>Source</th>
                </tr>
              </thead>
              <tbody>
                {activeStats.recentVisits.slice(0, 15).map(v => (
                  <tr key={v.id}>
                    <td style={{ whiteSpace: 'nowrap', fontSize: '.75rem', color: '#64748b' }}>
                      {fmtShortTime(v.visited_ts || v.created_at)}
                    </td>
                    <td>
                      <span style={{ marginRight: 6 }}>{countryCodeToFlag(v.country_code)}</span>
                      <strong>{v.country || 'Non déterminé'}</strong>
                      {v.city ? <span style={{ color: '#64748b', fontSize: '.75rem' }}> · {v.city}</span> : null}
                    </td>
                    <td style={{ maxWidth: 260 }}>
                      <div style={{ fontWeight: 600, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {v.page_title || v.path}
                      </div>
                      <div style={{ fontSize: '.72rem', color: '#0284c7' }}>{v.path}</div>
                    </td>
                    <td style={{ fontSize: '.76rem', color: '#475569' }}>
                      {v.device_type || 'Ordinateur'} · {v.browser || 'Autre'} ({v.os || 'Autre'})
                    </td>
                    <td style={{ fontSize: '.76rem', color: '#475569' }}>{v.referrer || 'Accès direct'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="adm-panel-sub">Aucune consultation récente sur ces critères.</p>
        )}
      </div>
    </section>
  );
}
