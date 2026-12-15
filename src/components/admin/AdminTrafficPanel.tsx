import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chart } from 'chart.js';
import {
  computeTrafficAnalytics,
  countryCodeToFlag,
  type DimensionTrafficRow,
  type TrafficRange
} from '../../lib/metrics';
import type { SiteVisit } from '../../types';

interface AdminTrafficPanelProps {
  visits: SiteVisit[];
  range: TrafficRange;
  onRangeChange: (next: TrafficRange) => void;
  clearing: boolean;
  onClearVisits: () => void;
  onRefresh: () => void;
  refreshing: boolean;
}

function fmtDateTime(ts?: number): string {
  if (!ts) return '—';
  try {
    return new Date(ts).toLocaleString('fr-FR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return '—';
  }
}

function getDeviceIcon(label: string): string {
  const low = label.toLowerCase();
  if (low.includes('mobile')) return 'fa-solid fa-mobile-screen-button';
  if (low.includes('tablette')) return 'fa-solid fa-tablet-screen-button';
  return 'fa-solid fa-desktop';
}

function getBrowserIcon(label: string): string {
  const low = label.toLowerCase();
  if (low.includes('chrome')) return 'fa-brands fa-chrome';
  if (low.includes('safari')) return 'fa-brands fa-safari';
  if (low.includes('firefox')) return 'fa-brands fa-firefox-browser';
  if (low.includes('edge')) return 'fa-brands fa-edge';
  if (low.includes('opera')) return 'fa-brands fa-opera';
  return 'fa-solid fa-globe';
}

function getSourceIcon(label: string): string {
  const low = label.toLowerCase();
  if (low.includes('google')) return 'fa-brands fa-google';
  if (low.includes('facebook')) return 'fa-brands fa-facebook';
  if (low.includes('instagram')) return 'fa-brands fa-instagram';
  if (low.includes('whatsapp')) return 'fa-brands fa-whatsapp';
  if (low.includes('linkedin')) return 'fa-brands fa-linkedin';
  if (low.includes('youtube')) return 'fa-brands fa-youtube';
  if (low.includes('tiktok')) return 'fa-brands fa-tiktok';
  if (low.includes('direct')) return 'fa-solid fa-arrow-right-to-bracket';
  return 'fa-solid fa-link';
}

function ProgressRowList({
  rows,
  emptyLabel,
  iconResolver,
  accentColor = '#0284c7'
}: {
  rows: DimensionTrafficRow[];
  emptyLabel: string;
  iconResolver?: (label: string) => string;
  accentColor?: string;
}) {
  if (!rows.length) {
    return <p className="adm-panel-sub">{emptyLabel}</p>;
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {rows.slice(0, 7).map(row => (
        <div key={row.label} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: '.82rem' }}>
            <span style={{ fontWeight: 600, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
              {iconResolver && <i className={iconResolver(row.label)} style={{ color: '#475569', width: 15, textAlign: 'center' }} />}
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.label}</span>
            </span>
            <span style={{ fontSize: '.76rem', color: '#475569', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
              <strong>{row.views}</strong> · {row.share}%
            </span>
          </div>
          <div style={{ height: 6, borderRadius: 999, background: '#f1f5f9', overflow: 'hidden' }}>
            <div
              style={{
                width: `${Math.max(4, Math.min(100, row.share))}%`,
                height: '100%',
                borderRadius: 999,
                background: accentColor
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export function AdminTrafficPanel({
  visits,
  range,
  onRangeChange,
  clearing,
  onClearVisits,
  onRefresh,
  refreshing
}: AdminTrafficPanelProps) {
  const [geoTab, setGeoTab] = useState<'countries' | 'cities'>('countries');
  const [techTab, setTechTab] = useState<'devices' | 'os'>('devices');
  const [browserTab, setBrowserTab] = useState<'browsers' | 'languages'>('browsers');
  const [logSearch, setLogSearch] = useState('');
  const [countryFilter, setCountryFilter] = useState('');

  const timelineCanvasRef = useRef<HTMLCanvasElement>(null);
  const countryCanvasRef = useRef<HTMLCanvasElement>(null);

  const stats = useMemo(() => computeTrafficAnalytics(visits, range), [visits, range]);

  const topCountry = stats.countries[0];
  const topPage = stats.pages[0];
  const topDevice = stats.devices[0];

  const filteredRecentVisits = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return stats.recentVisits.filter(v => {
      if (countryFilter && (v.country || 'Non déterminé') !== countryFilter) return false;
      if (!q) return true;
      return (
        (v.country || '').toLowerCase().includes(q) ||
        (v.city || '').toLowerCase().includes(q) ||
        (v.path || '').toLowerCase().includes(q) ||
        (v.page_title || '').toLowerCase().includes(q) ||
        (v.browser || '').toLowerCase().includes(q) ||
        (v.os || '').toLowerCase().includes(q) ||
        (v.device_type || '').toLowerCase().includes(q) ||
        (v.referrer || '').toLowerCase().includes(q) ||
        (v.user_email || '').toLowerCase().includes(q)
      );
    });
  }, [stats.recentVisits, logSearch, countryFilter]);

  useEffect(() => {
    const charts: Chart[] = [];
    const gridColor = 'rgba(15,23,42,.06)';

    if (stats.totalViews > 0 && timelineCanvasRef.current) {
      charts.push(
        new Chart(timelineCanvasRef.current, {
          type: 'bar',
          data: {
            labels: stats.timeline.labels,
            datasets: [
              {
                label: 'Pages vues',
                data: stats.timeline.views,
                backgroundColor: '#0284c7',
                borderRadius: 6,
                barPercentage: 0.65,
                categoryPercentage: 0.8
              },
              {
                label: 'Visiteurs uniques',
                data: stats.timeline.visitors,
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

    if (stats.countries.length > 0 && countryCanvasRef.current) {
      const top = stats.countries.slice(0, 6);
      const othersViews = stats.countries.slice(6).reduce((s, c) => s + c.views, 0);
      const labels = top.map(c => `${c.flag} ${c.country}`);
      const values = top.map(c => c.views);
      if (othersViews > 0) {
        labels.push('🌐 Autres pays');
        values.push(othersViews);
      }

      charts.push(
        new Chart(countryCanvasRef.current, {
          type: 'doughnut',
          data: {
            labels,
            datasets: [
              {
                data: values,
                backgroundColor: ['#0284c7', '#0f172a', '#10b981', '#f59e0b', '#6366f1', '#ec4899', '#94a3b8']
              }
            ]
          },
          options: {
            animation: false,
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: {
                position: 'bottom',
                labels: { boxWidth: 11, font: { size: 11 } }
              }
            }
          }
        })
      );
    }

    return () => {
      charts.forEach(c => c.destroy());
    };
  }, [stats]);

  const handleExportCsv = () => {
    if (!filteredRecentVisits.length) return;
    const headers = [
      'Date',
      'Pays',
      'Code',
      'Ville',
      'Page',
      'Titre',
      'Appareil',
      'Navigateur',
      'Système',
      'Source',
      'Langue',
      'Utilisateur'
    ];
    const escape = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = filteredRecentVisits.map(v =>
      [
        new Date(Number(v.visited_ts || v.created_at || 0)).toISOString(),
        v.country || 'Non déterminé',
        v.country_code || '',
        v.city || '',
        v.path || '/',
        v.page_title || '',
        v.device_type || '',
        v.browser || '',
        v.os || '',
        v.referrer || 'Accès direct',
        v.language || '',
        v.user_email || 'Visiteur anonyme'
      ]
        .map(escape)
        .join(';')
    );
    const csv = '\uFEFF' + [headers.map(escape).join(';'), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wemantche-audience-${range}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Period & Actions Toolbar */}
      <div
        className="adm-panel"
        style={{
          padding: '12px 16px',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontSize: '.82rem', fontWeight: 700, color: '#0f172a' }}>
            <i className="fa-regular fa-calendar" style={{ color: '#0284c7', marginRight: 6 }} />
            Période d&apos;analyse :
          </span>
          <div className="dash-seg" role="group" aria-label="Période de statistiques de trafic">
            {(
              [
                ['24h', '24 heures'],
                ['7j', '7 jours'],
                ['30j', '30 jours'],
                ['all', 'Tout']
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={`dash-seg-btn ${range === value ? 'is-active' : ''}`}
                onClick={() => onRangeChange(value)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="adm-secondary-btn"
            onClick={onRefresh}
            disabled={refreshing}
          >
            <i className={`fa-solid fa-rotate ${refreshing ? 'fa-spin' : ''}`} /> Actualiser
          </button>
          <button
            type="button"
            className="adm-secondary-btn"
            onClick={handleExportCsv}
            disabled={!filteredRecentVisits.length}
          >
            <i className="fa-solid fa-file-csv" /> Exporter CSV
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            style={{ color: '#ef4444', borderColor: 'rgba(239,68,68,.35)' }}
            onClick={onClearVisits}
            disabled={clearing || visits.length === 0}
          >
            <i className="fa-regular fa-trash-can" /> Réinitialiser ({visits.length})
          </button>
        </div>
      </div>

      {/* 5-Cell Audience KPI Strip */}
      <div className="adm-ledger-strip">
        <div className="adm-ledger-cell" style={{ cursor: 'default' }}>
          <div className="adm-ledger-top">
            <span>Pages consultées (vues)</span>
            <i className="fa-solid fa-eye" />
          </div>
          <div className="adm-ledger-val">{stats.totalViews}</div>
          <div className="adm-ledger-sub">
            {stats.avgPagesPerSession} page(s) / session en moyenne
          </div>
        </div>

        <div className="adm-ledger-cell" style={{ cursor: 'default' }}>
          <div className="adm-ledger-top">
            <span>Visiteurs uniques</span>
            <i className="fa-solid fa-user-check" />
          </div>
          <div className="adm-ledger-val">{stats.uniqueVisitors}</div>
          <div className="adm-ledger-sub">{stats.uniqueSessions} session(s) enregistrée(s)</div>
        </div>

        <div className="adm-ledger-cell" style={{ cursor: 'default' }}>
          <div className="adm-ledger-top">
            <span>Pays des visiteurs</span>
            <i className="fa-solid fa-earth-africa" />
          </div>
          <div className="adm-ledger-val">{stats.countriesCount}</div>
          <div className="adm-ledger-sub">
            {topCountry
              ? `N°1 : ${topCountry.flag} ${topCountry.country} (${topCountry.share}%)`
              : 'Aucun pays enregistré'}
          </div>
        </div>

        <div className="adm-ledger-cell" style={{ cursor: 'default' }}>
          <div className="adm-ledger-top">
            <span>Routes distinctes</span>
            <i className="fa-solid fa-file-lines" />
          </div>
          <div className="adm-ledger-val">{stats.pagesCount}</div>
          <div className="adm-ledger-sub">
            {topPage ? `Top : ${topPage.path} (${topPage.views})` : 'Aucune page enregistrée'}
          </div>
        </div>

        <div className="adm-ledger-cell" style={{ cursor: 'default' }}>
          <div className="adm-ledger-top">
            <span>Appareil principal</span>
            <i className={topDevice ? getDeviceIcon(topDevice.label) : 'fa-solid fa-mobile-screen-button'} />
          </div>
          <div className="adm-ledger-val">{topDevice ? topDevice.label : '—'}</div>
          <div className="adm-ledger-sub">
            {topDevice ? `${topDevice.share}% des consultations` : 'En attente de visites'}
          </div>
        </div>
      </div>

      {/* Primary Charts: Timeline + Countries Doughnut */}
      <div className="adm-split-primary">
        <div className="adm-panel">
          <div className="adm-panel-head">
            <div>
              <h2>
                <i className="fa-solid fa-chart-column" /> Évolution des consultations
              </h2>
              <p className="adm-panel-sub">Pages vues et visiteurs uniques sur la période sélectionnée</p>
            </div>
          </div>
          <div className="dash-chart-box" style={{ height: 240 }}>
            {stats.totalViews > 0 ? (
              <canvas ref={timelineCanvasRef} />
            ) : (
              <div className="dash-chart-empty">
                <div className="dash-chart-bars-ghost" aria-hidden="true">
                  <span style={{ height: 34 }} />
                  <span style={{ height: 52 }} />
                  <span style={{ height: 28 }} />
                  <span style={{ height: 46 }} />
                  <span style={{ height: 38 }} />
                </div>
                <p>Aucune consultation enregistrée sur cette période.</p>
              </div>
            )}
          </div>
        </div>

        <div className="adm-panel">
          <div className="adm-panel-head">
            <div>
              <h3>
                <i className="fa-solid fa-globe" /> Répartition par pays
              </h3>
              <p className="adm-panel-sub">Provenance géographique des visiteurs du site</p>
            </div>
          </div>
          <div className="dash-chart-box" style={{ height: 240 }}>
            {stats.countries.length > 0 ? (
              <canvas ref={countryCanvasRef} />
            ) : (
              <div className="dash-chart-empty">
                <p>Les pays apparaîtront dès les prochaines visites publiques.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Countries / Cities Table + Top Consulted Pages Table */}
      <div className="adm-split-ops">
        <div className="adm-panel">
          <div className="adm-panel-head">
            <div>
              <h3>
                <i className="fa-solid fa-flag" /> Pays &amp; villes où le site est consulté
              </h3>
              <p className="adm-panel-sub">Cliquez sur un pays pour filtrer le journal des visites ci-dessous</p>
            </div>
            <div className="dash-seg" role="tablist" aria-label="Afficher par pays ou par ville">
              <button
                type="button"
                role="tab"
                aria-selected={geoTab === 'countries'}
                className={`dash-seg-btn ${geoTab === 'countries' ? 'is-active' : ''}`}
                onClick={() => setGeoTab('countries')}
              >
                Pays ({stats.countries.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={geoTab === 'cities'}
                className={`dash-seg-btn ${geoTab === 'cities' ? 'is-active' : ''}`}
                onClick={() => setGeoTab('cities')}
              >
                Villes ({stats.cities.length})
              </button>
            </div>
          </div>

          {geoTab === 'countries' ? (
            stats.countries.length ? (
              <div style={{ overflowX: 'auto' }}>
                <table className="adm-compact-table">
                  <thead>
                    <tr>
                      <th>Pays</th>
                      <th>Ville principale</th>
                      <th style={{ textAlign: 'right' }}>Visiteurs</th>
                      <th style={{ textAlign: 'right' }}>Vues</th>
                      <th style={{ width: 110 }}>Part</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.countries.map(c => {
                      const active = countryFilter === c.country;
                      return (
                        <tr
                          key={`${c.country_code}-${c.country}`}
                          onClick={() => setCountryFilter(prev => (prev === c.country ? '' : c.country))}
                          style={{
                            cursor: 'pointer',
                            background: active ? '#f0f9ff' : undefined
                          }}
                          title="Cliquer pour filtrer le journal sur ce pays"
                        >
                          <td>
                            <span style={{ marginRight: 7 }}>{c.flag}</span>
                            <strong>{c.country}</strong>
                            {c.country_code ? (
                              <span style={{ marginLeft: 6, fontSize: '.72rem', color: '#64748b' }}>
                                ({c.country_code})
                              </span>
                            ) : null}
                          </td>
                          <td style={{ color: '#475569', fontSize: '.78rem' }}>{c.topCity || '—'}</td>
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
                              <span style={{ fontSize: '.74rem', color: '#475569', minWidth: 36, textAlign: 'right' }}>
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
              <div className="dash-empty">
                <p>Aucune donnée géographique sur cette période.</p>
              </div>
            )
          ) : stats.cities.length ? (
            <div style={{ overflowX: 'auto' }}>
              <table className="adm-compact-table">
                <thead>
                  <tr>
                    <th>Ville</th>
                    <th>Pays</th>
                    <th style={{ textAlign: 'right' }}>Vues</th>
                    <th style={{ width: 110 }}>Part</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.cities.map(c => (
                    <tr key={`${c.city}-${c.country}`}>
                      <td>
                        <strong>{c.city}</strong>
                      </td>
                      <td>
                        {countryCodeToFlag(c.country_code)} {c.country}
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 700 }}>{c.views}</td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <div style={{ flex: 1, height: 6, borderRadius: 999, background: '#f1f5f9', overflow: 'hidden' }}>
                            <div
                              style={{
                                width: `${Math.max(5, Math.min(100, c.share))}%`,
                                height: '100%',
                                background: '#0f172a',
                                borderRadius: 999
                              }}
                            />
                          </div>
                          <span style={{ fontSize: '.74rem', color: '#475569', minWidth: 36, textAlign: 'right' }}>
                            {c.share}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="dash-empty">
              <p>Aucune ville détectée sur cette période.</p>
            </div>
          )}
        </div>

        <div className="adm-panel">
          <div className="adm-panel-head">
            <div>
              <h3>
                <i className="fa-solid fa-layer-group" /> Pages les plus consultées
              </h3>
              <p className="adm-panel-sub">Classement des URLs et fiches consultées par vos visiteurs</p>
            </div>
          </div>

          {stats.pages.length ? (
            <div style={{ overflowX: 'auto' }}>
              <table className="adm-compact-table">
                <thead>
                  <tr>
                    <th>Page / URL</th>
                    <th style={{ textAlign: 'right' }}>Visiteurs</th>
                    <th style={{ textAlign: 'right' }}>Vues</th>
                    <th style={{ width: 105 }}>Part</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.pages.slice(0, 15).map(p => (
                    <tr key={p.path}>
                      <td style={{ maxWidth: 260 }}>
                        <div
                          style={{
                            fontWeight: 700,
                            color: '#0f172a',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis'
                          }}
                          title={p.title}
                        >
                          {p.title || p.path}
                        </div>
                        <div
                          style={{
                            fontSize: '.73rem',
                            color: '#0284c7',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis'
                          }}
                          title={p.path}
                        >
                          {p.path}
                        </div>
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
                          <span style={{ fontSize: '.74rem', color: '#475569', minWidth: 36, textAlign: 'right' }}>
                            {p.share}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="dash-empty">
              <p>Aucune page consultée sur cette période.</p>
            </div>
          )}
        </div>
      </div>

      {/* 3-Column Technical & Acquisition Breakdown */}
      <div className="adm-intel-grid">
        <div className="adm-panel">
          <div className="adm-panel-head">
            <div>
              <h3>
                <i className="fa-solid fa-laptop-mobile" /> Appareils &amp; Systèmes
              </h3>
              <p className="adm-panel-sub">Équipements utilisés par les visiteurs</p>
            </div>
            <div className="dash-seg" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={techTab === 'devices'}
                className={`dash-seg-btn ${techTab === 'devices' ? 'is-active' : ''}`}
                onClick={() => setTechTab('devices')}
              >
                Appareils
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={techTab === 'os'}
                className={`dash-seg-btn ${techTab === 'os' ? 'is-active' : ''}`}
                onClick={() => setTechTab('os')}
              >
                OS
              </button>
            </div>
          </div>
          {techTab === 'devices' ? (
            <ProgressRowList
              rows={stats.devices}
              emptyLabel="Aucun appareil enregistré."
              iconResolver={getDeviceIcon}
              accentColor="#0284c7"
            />
          ) : (
            <ProgressRowList
              rows={stats.operatingSystems}
              emptyLabel="Aucun système enregistré."
              accentColor="#0f172a"
            />
          )}
        </div>

        <div className="adm-panel">
          <div className="adm-panel-head">
            <div>
              <h3>
                <i className="fa-solid fa-compass" /> Navigateurs &amp; Langues
              </h3>
              <p className="adm-panel-sub">Environnement logiciel du visiteur</p>
            </div>
            <div className="dash-seg" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={browserTab === 'browsers'}
                className={`dash-seg-btn ${browserTab === 'browsers' ? 'is-active' : ''}`}
                onClick={() => setBrowserTab('browsers')}
              >
                Navigateurs
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={browserTab === 'languages'}
                className={`dash-seg-btn ${browserTab === 'languages' ? 'is-active' : ''}`}
                onClick={() => setBrowserTab('languages')}
              >
                Langues
              </button>
            </div>
          </div>
          {browserTab === 'browsers' ? (
            <ProgressRowList
              rows={stats.browsers}
              emptyLabel="Aucun navigateur enregistré."
              iconResolver={getBrowserIcon}
              accentColor="#6366f1"
            />
          ) : (
            <ProgressRowList
              rows={stats.languages}
              emptyLabel="Aucune langue enregistrée."
              accentColor="#0ea5e9"
            />
          )}
        </div>

        <div className="adm-panel">
          <div className="adm-panel-head">
            <div>
              <h3>
                <i className="fa-solid fa-share-nodes" /> Sources de trafic
              </h3>
              <p className="adm-panel-sub">Origine des visites (direct, moteurs, réseaux)</p>
            </div>
          </div>
          <ProgressRowList
            rows={stats.referrers}
            emptyLabel="Aucune source de trafic enregistrée."
            iconResolver={getSourceIcon}
            accentColor="#10b981"
          />
        </div>
      </div>

      {/* Recent Consultations Log */}
      <div className="adm-panel">
        <div className="adm-panel-head">
          <div>
            <h3>
              <i className="fa-solid fa-clock-rotate-left" /> Journal des consultations récentes
            </h3>
            <p className="adm-panel-sub">
              {filteredRecentVisits.length} consultation(s) affichée(s)
              {countryFilter ? ` · Filtré sur : ${countryFilter}` : ''}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {countryFilter && (
              <button
                type="button"
                className="adm-secondary-btn"
                onClick={() => setCountryFilter('')}
              >
                <i className="fa-solid fa-xmark" /> {countryFilter}
              </button>
            )}
            <input
              type="search"
              className="form-input"
              placeholder="Filtrer pays, ville, page, appareil…"
              value={logSearch}
              onChange={e => setLogSearch(e.target.value)}
              style={{ width: 250, minHeight: 36, padding: '6px 11px', fontSize: '.82rem' }}
            />
          </div>
        </div>

        {filteredRecentVisits.length ? (
          <div style={{ overflowX: 'auto' }}>
            <table className="adm-compact-table">
              <thead>
                <tr>
                  <th>Date &amp; heure</th>
                  <th>Pays &amp; ville</th>
                  <th>Page consultée</th>
                  <th>Appareil / Navigateur</th>
                  <th>Source</th>
                  <th>Visiteur</th>
                </tr>
              </thead>
              <tbody>
                {filteredRecentVisits.slice(0, 60).map(v => (
                  <tr key={v.id}>
                    <td style={{ whiteSpace: 'nowrap', color: '#64748b', fontSize: '.77rem' }}>
                      {fmtDateTime(v.visited_ts || v.created_at)}
                    </td>
                    <td>
                      <span style={{ marginRight: 6 }}>{countryCodeToFlag(v.country_code)}</span>
                      <strong>{v.country || 'Non déterminé'}</strong>
                      {v.city ? (
                        <div style={{ fontSize: '.73rem', color: '#64748b' }}>
                          {v.city}{v.region && v.region !== v.city ? `, ${v.region}` : ''}
                        </div>
                      ) : null}
                    </td>
                    <td style={{ maxWidth: 260 }}>
                      <div
                        style={{
                          fontWeight: 600,
                          color: '#0f172a',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}
                        title={v.page_title || v.path}
                      >
                        {v.page_title || v.path}
                      </div>
                      <div style={{ fontSize: '.73rem', color: '#0284c7' }}>{v.path}</div>
                    </td>
                    <td style={{ fontSize: '.78rem', color: '#334155' }}>
                      <div>
                        <i className={getDeviceIcon(v.device_type || '')} style={{ marginRight: 5, color: '#64748b' }} />
                        {v.device_type || 'Ordinateur'}
                        {v.screen ? ` (${v.screen})` : ''}
                      </div>
                      <div style={{ fontSize: '.73rem', color: '#64748b' }}>
                        {v.browser || 'Autre'} · {v.os || 'Autre'}
                      </div>
                    </td>
                    <td style={{ fontSize: '.78rem', color: '#334155', whiteSpace: 'nowrap' }}>
                      <i className={getSourceIcon(v.referrer || '')} style={{ marginRight: 5, color: '#64748b' }} />
                      {v.referrer || 'Accès direct'}
                    </td>
                    <td style={{ fontSize: '.77rem', color: '#475569' }}>
                      {v.user_email ? (
                        <span style={{ fontWeight: 600, color: '#0f172a' }}>{v.user_email}</span>
                      ) : (
                        <span>Anonyme ({(v.language || 'fr').toUpperCase()})</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="dash-empty">
            <span className="dash-empty-ico">
              <i className="fa-solid fa-earth-africa" />
            </span>
            <p>Aucune consultation enregistrée pour ces critères.</p>
          </div>
        )}
      </div>
    </div>
  );
}
