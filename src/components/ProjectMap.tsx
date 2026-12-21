import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { MapPin } from '../lib/types';

interface ProjectMapProps {
  pins: MapPin[];
  heightClass?: string;
  onSelectProject?: (projectId: number) => void;
  interactive?: boolean;
}

function getPinColor(status: MapPin['status']): string {
  switch (status) {
    case 'Critical':
      return '#DC2626';
    case 'Delayed':
      return '#D97706';
    case 'Completed':
      return '#10B981';
    default:
      return '#1D74C6';
  }
}

function createPinIcon(status: MapPin['status']) {
  const fill = getPinColor(status);
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="40" viewBox="0 0 32 40" fill="none">
      <path d="M16 1C8.268 1 2 7.268 2 15C2 24.8 16 39 16 39C16 39 30 24.8 30 15C30 7.268 23.732 1 16 1Z" fill="${fill}" stroke="#ffffff" stroke-width="2"/>
      <circle cx="16" cy="14.5" r="5.5" fill="#ffffff"/>
    </svg>
  `;
  return L.divIcon({
    html: svg,
    className: 'civic-map-pin',
    iconSize: [32, 40],
    iconAnchor: [16, 39],
    popupAnchor: [0, -34],
  });
}

export function ProjectMap({ pins, heightClass = 'h-[400px]', onSelectProject, interactive = true }: ProjectMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [28.6139, 77.209],
      zoom: 10,
      scrollWheelZoom: interactive,
      dragging: interactive,
      zoomControl: interactive,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, [interactive]);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    if (pins.length === 0) return;

    const bounds: Array<[number, number]> = [];
    for (const pin of pins) {
      const marker = L.marker([pin.latitude, pin.longitude], {
        icon: createPinIcon(pin.status),
      });

      // Build popup DOM safely using textContent to prevent XSS
      const wrap = document.createElement('div');
      wrap.style.minWidth = '180px';
      const title = document.createElement('div');
      title.textContent = pin.name;
      title.style.fontWeight = '700';
      title.style.fontSize = '13px';
      title.style.color = '#0f172a';
      title.style.marginBottom = '4px';

      const meta = document.createElement('div');
      meta.textContent = `${pin.department} · ${pin.zone}`;
      meta.style.fontSize = '11px';
      meta.style.color = '#64748b';
      meta.style.marginBottom = '6px';

      const stats = document.createElement('div');
      stats.textContent = `Budget: ₹${pin.budget_m.toFixed(1)}M | Spent: ₹${pin.spent_m.toFixed(1)}M | ${pin.progress_pct}%`;
      stats.style.fontSize = '11px';
      stats.style.color = '#103F60';
      stats.style.fontWeight = '600';

      const statusLine = document.createElement('div');
      statusLine.textContent = `Status: ${pin.status}`;
      statusLine.style.fontSize = '11px';
      statusLine.style.marginTop = '4px';
      statusLine.style.color = getPinColor(pin.status);
      statusLine.style.fontWeight = '600';

      wrap.appendChild(title);
      wrap.appendChild(meta);
      wrap.appendChild(stats);
      wrap.appendChild(statusLine);

      if (onSelectProject) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = 'View Project Details';
        btn.style.marginTop = '8px';
        btn.style.padding = '4px 10px';
        btn.style.fontSize = '11px';
        btn.style.fontWeight = '600';
        btn.style.background = '#103F60';
        btn.style.color = '#fff';
        btn.style.borderRadius = '6px';
        btn.style.border = 'none';
        btn.style.cursor = 'pointer';
        btn.onclick = () => onSelectProject(pin.id);
        wrap.appendChild(btn);
      }

      marker.bindPopup(wrap);
      marker.addTo(layer);
      bounds.push([pin.latitude, pin.longitude]);
    }

    if (bounds.length === 1) {
      map.setView(bounds[0], 12);
    } else if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 12 });
    }
  }, [pins, onSelectProject]);

  return (
    <div
      ref={containerRef}
      className={`w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 ${heightClass}`}
      aria-label="Interactive project locations map"
    />
  );
}
