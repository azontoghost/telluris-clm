import { BenchmarkSite } from '../data/benchmarks';

export interface GeoJsonFeature {
  type: 'Feature';
  geometry: {
    type: 'Point' | 'Polygon';
    coordinates: [number, number] | [number, number][][];
  };
  properties: Record<string, string | number | boolean>;
}

export interface GeoJsonFeatureCollection {
  type: 'FeatureCollection';
  name: string;
  features: GeoJsonFeature[];
}

function metersToWgs84(lat0: number, lon0: number, dxM: number, dyM: number): [number, number] {
  const dLat = dyM / 111320;
  const dLon = dxM / (111320 * Math.max(0.1, Math.cos((lat0 * Math.PI) / 180)));
  return [Number((lon0 + dLon).toFixed(6)), Number((lat0 + dLat).toFixed(6))];
}

/**
 * Exports Spatial SPDE / Split-Conformal exceedance grid cells and monitoring wells
 * as an RFC 7946 GeoJSON FeatureCollection for QGIS / ArcGIS ingestion.
 */
export function buildSpatialExceedanceGeoJson(params: {
  site: BenchmarkSite;
  grid: Float32Array | Float64Array | number[];
  cols: number;
  rows: number;
  widthM: number;
  heightM: number;
  criterion: number;
  layerLabel: string;
}): GeoJsonFeatureCollection {
  const { site, grid, cols, rows, widthM, heightM, criterion, layerLabel } = params;
  const cellW = widthM / cols;
  const cellH = heightM / rows;
  const features: GeoJsonFeature[] = [];

  // Monitoring wells
  for (const w of site.wells) {
    const dx = w.x - widthM * 0.5;
    const dy = heightM * 0.5 - w.y;
    features.push({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: metersToWgs84(site.lat, site.lon, dx, dy),
      },
      properties: {
        featureKind: 'monitoring_well',
        wellId: w.id,
        label: w.label,
        aquiferUnit: w.aquiferUnit,
        depthM: w.depthM,
      },
    });
  }

  // Exceedance cells
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const val = grid[r * cols + c];
      if (val < criterion) continue;
      const x0 = c * cellW - widthM * 0.5;
      const y0 = heightM * 0.5 - r * cellH;
      const p1 = metersToWgs84(site.lat, site.lon, x0, y0);
      const p2 = metersToWgs84(site.lat, site.lon, x0 + cellW, y0);
      const p3 = metersToWgs84(site.lat, site.lon, x0 + cellW, y0 - cellH);
      const p4 = metersToWgs84(site.lat, site.lon, x0, y0 - cellH);
      features.push({
        type: 'Feature',
        geometry: {
          type: 'Polygon',
          coordinates: [[p1, p2, p3, p4, p1]],
        },
        properties: {
          featureKind: 'exceedance_cell',
          layer: layerLabel,
          concentration: Number(val.toFixed(4)),
          criterion,
          exceedanceRatio: Number((val / Math.max(1e-9, criterion)).toFixed(3)),
        },
      });
    }
  }

  return {
    type: 'FeatureCollection',
    name: `${site.code}_${layerLabel}_exceedance`,
    features,
  };
}

export function downloadGeoJson(fc: GeoJsonFeatureCollection, filename: string): void {
  const blob = new Blob([JSON.stringify(fc, null, 2)], { type: 'application/geo+json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Generates an Excel-compatible SpreadsheetML (.xls) multi-sheet workbook string
 * for DRO-CVaR soil routing schedules and regulatory variance shadow prices.
 */
export function buildMultiSheetExcelXml(
  sheets: { name: string; rows: (string | number)[][] }[]
): string {
  const esc = (s: string | number) =>
    String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const wsXml = sheets
    .map((sh) => {
      const rowsXml = sh.rows
        .map(
          (row) =>
            `<Row>${row
              .map((cell) =>
                typeof cell === 'number' && Number.isFinite(cell)
                  ? `<Cell><Data ss:Type="Number">${cell}</Data></Cell>`
                  : `<Cell><Data ss:Type="String">${esc(cell)}</Data></Cell>`
              )
              .join('')}</Row>`
        )
        .join('');
      return `<Worksheet ss:Name="${esc(sh.name.slice(0, 31))}"><Table>${rowsXml}</Table></Worksheet>`;
    })
    .join('');
  return `<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">${wsXml}</Workbook>`;
}
