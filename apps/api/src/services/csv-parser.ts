import { eq } from 'drizzle-orm';
import { db } from '@wmt/db';
import { organizations, plants, distributors, deliveryOrders, allocations } from '@wmt/db';

interface CsvRow {
  doNumber: string;
  category: string;
  plantCode: string;
  shipToParty: string;
  distributorCode: string;
  incoterms: string;
  volumeCbm: string;
  weightKg: string;
  pieces: string;
  transporterCode: string;
}

interface ImportResult {
  created: number;
  updated: number;
  errors: { row: number; message: string }[];
}

const CSV_HEADERS = [
  'DO Number',
  'Category',
  'Plant',
  'Ship-to-party',
  'Distributor',
  'Incoterms',
  'Volume CBM',
  'Weight KG',
  'Pieces',
  'Transporter Code',
];

export function parseCsvText(text: string): CsvRow[] {
  const lines = text.trim().split('\n');
  if (lines.length < 2) return [];

  // Skip header row
  return lines.slice(1).map((line) => {
    const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    return {
      doNumber: cols[0] || '',
      category: cols[1] || '',
      plantCode: cols[2] || '',
      shipToParty: cols[3] || '',
      distributorCode: cols[4] || '',
      incoterms: cols[5] || '',
      volumeCbm: cols[6] || '',
      weightKg: cols[7] || '',
      pieces: cols[8] || '',
      transporterCode: cols[9] || '',
    };
  });
}

export async function processAllocationImport(
  rows: CsvRow[],
  batch: string,
  allocationDate: string,
): Promise<ImportResult> {
  const result: ImportResult = { created: 0, updated: 0, errors: [] };

  // Pre-fetch lookup tables
  const [allOrgs, allPlants, allDistributors] = await Promise.all([
    db.select().from(organizations),
    db.select().from(plants),
    db.select().from(distributors),
  ]);

  const orgByCode = new Map(allOrgs.map((o) => [o.code, o]));
  const plantByCode = new Map(allPlants.map((p) => [p.code, p]));
  const distByCode = new Map(allDistributors.map((d) => [d.distributorCode, d]));

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNum = i + 2; // +2 for 1-based index + header row

    // Validate required fields
    if (!row.doNumber) {
      result.errors.push({ row: rowNum, message: 'Missing DO Number' });
      continue;
    }
    if (!row.category) {
      result.errors.push({ row: rowNum, message: 'Missing Category' });
      continue;
    }

    // Resolve plant
    const plant = plantByCode.get(row.plantCode);
    if (!plant) {
      result.errors.push({ row: rowNum, message: `Plant not found: ${row.plantCode}` });
      continue;
    }

    // Resolve distributor
    const dist = distByCode.get(row.distributorCode);
    if (!dist) {
      result.errors.push({ row: rowNum, message: `Distributor not found: ${row.distributorCode}` });
      continue;
    }

    // Resolve transporter
    const org = orgByCode.get(row.transporterCode);
    if (!org) {
      result.errors.push({ row: rowNum, message: `Transporter not found: ${row.transporterCode}` });
      continue;
    }

    try {
      // Upsert delivery order
      const existing = await db.query.deliveryOrders.findFirst({
        where: eq(deliveryOrders.doNumber, row.doNumber),
      });

      let doId: string;
      if (existing) {
        await db
          .update(deliveryOrders)
          .set({
            category: row.category,
            plantId: plant.id,
            distributorId: dist.id,
            incoterms: row.incoterms || null,
            volumeCbm: row.volumeCbm || null,
            weightKg: row.weightKg || null,
            pieceCount: row.pieces ? parseInt(row.pieces, 10) : null,
            shipToParty: row.shipToParty || null,
            updatedAt: new Date(),
          })
          .where(eq(deliveryOrders.id, existing.id));
        doId = existing.id;
        result.updated++;
      } else {
        const [created] = await db
          .insert(deliveryOrders)
          .values({
            doNumber: row.doNumber,
            category: row.category,
            plantId: plant.id,
            distributorId: dist.id,
            incoterms: row.incoterms || null,
            volumeCbm: row.volumeCbm || null,
            weightKg: row.weightKg || null,
            pieceCount: row.pieces ? parseInt(row.pieces, 10) : null,
            shipToParty: row.shipToParty || null,
          })
          .returning();
        doId = created.id;
        result.created++;
      }

      // Create allocation
      await db.insert(allocations).values({
        deliveryOrderId: doId,
        transporterOrgId: org.id,
        allocationDate,
        allocationBatch: batch,
        status: 'pending',
      });
    } catch (err: any) {
      result.errors.push({ row: rowNum, message: err.message || 'Unknown error' });
    }
  }

  return result;
}
