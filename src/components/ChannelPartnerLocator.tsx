import L from 'leaflet';
import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Building2, Mail, MapPin, Phone } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { ChannelPartner } from '../types';

interface PartnersResponse {
  partners: ChannelPartner[];
  verified_count?: number;
  filters: {
    districts: string[];
    taluks: string[];
    partner_types: string[];
  };
  demo_notice: string;
}

// Custom inline SVG pin icon so markers never rely on missing Leaflet PNG image paths
function createPinIcon(isSelected: boolean, isVerified: boolean): L.DivIcon {
  const fill = isSelected ? '#0D9488' : isVerified ? '#047857' : '#1B4FD8';
  const size = isSelected ? 34 : 28;
  return L.divIcon({
    className: 'setu-leaflet-pin',
    html: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter: drop-shadow(0 2px 4px rgba(11,25,44,0.35));">
      <path d="M12 2C8.13 2 5 5.13 5 9C5 14.25 12 22 12 22C12 22 19 14.25 19 9C19 5.13 15.87 2 12 2Z" fill="${fill}" stroke="#FFFFFF" stroke-width="1.8"/>
      <circle cx="12" cy="9" r="2.8" fill="#FFFFFF"/>
    </svg>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size],
    popupAnchor: [0, -size + 4],
  });
}

export const ChannelPartnerLocator: React.FC = () => {
  const [partners, setPartners] = useState<ChannelPartner[]>([]);
  const [districts, setDistricts] = useState<string[]>(['Bagalkote']);
  const [taluks, setTaluks] = useState<string[]>([]);
  const [partnerTypes, setPartnerTypes] = useState<string[]>([]);
  const [demoNotice, setDemoNotice] = useState('');

  const [selectedDistrict, setSelectedDistrict] = useState('All');
  const [selectedTaluk, setSelectedTaluk] = useState('All');
  const [selectedType, setSelectedType] = useState('All');
  const [selectedPartner, setSelectedPartner] = useState<ChannelPartner | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    let active = true;
    async function loadPartners() {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (selectedDistrict !== 'All') params.set('district', selectedDistrict);
        if (selectedTaluk !== 'All') params.set('taluk', selectedTaluk);
        if (selectedType !== 'All') params.set('partner_type', selectedType);

        const res = await apiRequest<PartnersResponse>(
          `/api/channel-partners${params.toString() ? `?${params.toString()}` : ''}`
        );
        if (!active) return;
        setPartners(res.partners);
        setDistricts(res.filters.districts);
        setTaluks(res.filters.taluks);
        setPartnerTypes(res.filters.partner_types);
        setDemoNotice(res.demo_notice);

        setSelectedPartner((prev) => {
          if (prev && res.partners.some((p) => p.id === prev.id)) return prev;
          return res.partners[0] ?? null;
        });
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load channel partners.');
      } finally {
        if (active) setLoading(false);
      }
    }
    loadPartners();
    return () => {
      active = false;
    };
  }, [selectedDistrict, selectedTaluk, selectedType]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [16.185, 75.67],
      zoom: 9,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    markersLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  // Sync markers whenever partners or selectedPartner change
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    partners.forEach((p) => {
      const isSelected = selectedPartner?.id === p.id;
      const isVerified = !p.is_demo_data;
      const marker = L.marker([p.latitude, p.longitude], {
        icon: createPinIcon(isSelected, isVerified),
      });

      marker.bindTooltip(
        `${p.partner_name} (${p.taluk}) — ${isVerified ? 'Verified Partner' : 'Demonstration Entry'}`,
        {
          direction: 'top',
          offset: [0, -28],
        }
      );

      marker.on('click', () => {
        setSelectedPartner(p);
      });

      marker.addTo(layer);
    });

    if (selectedPartner) {
      map.flyTo([selectedPartner.latitude, selectedPartner.longitude], 11, {
        duration: 0.6,
      });
    } else if (partners.length > 0) {
      const bounds = L.latLngBounds(partners.map((p) => [p.latitude, p.longitude] as [number, number]));
      map.fitBounds(bounds, { padding: [36, 36] });
    }
  }, [partners, selectedPartner]);

  return (
    <div className="space-y-6">
      {/* Header & Filters */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div>
          <h1 className="text-xl font-bold text-[#0B192C]">
            Channel Partner Locator — Bagalkote District, Karnataka
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Interactive OpenStreetMap directory of facilitation desks, Lead Bank offices, DIC centers, and channelizing agencies across Bagalkote district taluks.
          </p>
        </div>

        {/* Explicit Demonstration Data Banner */}
        <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 flex items-start gap-3 text-xs text-amber-900">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <div>
            <strong>Demonstration Dataset Notice:</strong>{' '}
            {demoNotice ||
              'Curated sample dataset clearly labelled as demonstration data for Bagalkote district until real verified branch contact records are connected.'}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="map-district" className="block text-xs font-medium text-slate-600 mb-1">
              District
            </label>
            <select
              id="map-district"
              value={selectedDistrict}
              onChange={(e) => setSelectedDistrict(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
            >
              <option value="All">All Districts</option>
              {districts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="map-taluk" className="block text-xs font-medium text-slate-600 mb-1">
              Taluk / Town
            </label>
            <select
              id="map-taluk"
              value={selectedTaluk}
              onChange={(e) => setSelectedTaluk(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
            >
              <option value="All">All Taluks ({taluks.length})</option>
              {taluks.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="map-type" className="block text-xs font-medium text-slate-600 mb-1">
              Partner Type
            </label>
            <select
              id="map-type"
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
            >
              <option value="All">All Partner Types</option>
              {partnerTypes.map((pt) => (
                <option key={pt} value={pt}>
                  {pt}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Map + Directory Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div ref={mapContainerRef} className="w-full h-[460px]" />
          </div>

          {/* Selected Partner Detail Panel */}
          {selectedPartner && (
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-200">
                <div>
                  <p className="text-xs font-medium text-[#0D9488]">
                    {selectedPartner.partner_type} · {selectedPartner.taluk}, {selectedPartner.district}
                  </p>
                  <h2 className="text-lg font-bold text-[#0B192C] mt-0.5">
                    {selectedPartner.partner_name}
                  </h2>
                </div>
                {selectedPartner.is_demo_data ? (
                  <span className="text-xs font-semibold text-amber-800">Demonstration Entry</span>
                ) : (
                  <span className="text-xs font-semibold text-emerald-700">Verified Partner</span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="flex items-start gap-2.5 text-slate-700">
                  <MapPin className="w-4 h-4 text-[#1B4FD8] shrink-0 mt-0.5" />
                  <span>{selectedPartner.address}</span>
                </div>
                <div className="space-y-2 text-slate-700">
                  <p className="flex items-center gap-2 font-mono-num text-xs">
                    <Phone className="w-4 h-4 text-[#0D9488] shrink-0" />
                    {selectedPartner.contact_phone}
                  </p>
                  {selectedPartner.contact_email && (
                    <p className="flex items-center gap-2 font-mono-num text-xs">
                      <Mail className="w-4 h-4 text-[#0D9488] shrink-0" />
                      {selectedPartner.contact_email}
                    </p>
                  )}
                </div>
              </div>

              {selectedPartner.supported_schemes && (
                <div className="pt-3 border-t border-slate-100 text-xs text-slate-700">
                  <strong className="text-[#0B192C]">Facilitated Schemes:</strong>{' '}
                  {selectedPartner.supported_schemes}
                </div>
              )}
            </section>
          )}
        </div>

        {/* Interactive Partner List */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#0B192C] flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#1B4FD8]" />
              Channel Partners (<span className="font-mono-num">{partners.length}</span>)
            </h2>
            <span className="text-xs text-slate-500">Click to focus map</span>
          </div>

          {loading ? (
            <div className="p-5 space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-20 bg-slate-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : partners.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No channel partners match your selected filters. Try resetting Taluk or Partner Type.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[620px] overflow-y-auto">
              {partners.map((p) => {
                const active = selectedPartner?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPartner(p)}
                    className={`w-full text-left px-5 py-4 transition-colors cursor-pointer ${
                      active ? 'bg-blue-50/80' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className={`text-sm font-semibold ${active ? 'text-[#1B4FD8]' : 'text-[#0B192C]'}`}>
                        {p.partner_name}
                      </p>
                    </div>
                    <p className="text-xs font-medium mt-0.5 flex flex-wrap items-center gap-x-1.5">
                      <span className="text-[#0D9488]">{p.partner_type} · {p.taluk}</span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className={p.is_demo_data ? 'text-amber-700' : 'text-emerald-700'}>
                        {p.is_demo_data ? 'Demo' : 'Verified'}
                      </span>
                    </p>
                    <p className="text-xs text-slate-600 mt-1 line-clamp-2">{p.address}</p>
                    <p className="text-xs text-slate-500 font-mono-num mt-1">{p.contact_phone}</p>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
