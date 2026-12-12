import { pool } from '../config/db';

export type Produit = {
  idProduit: string;
  nomProduit: string;
  prixUnitaire: number;
};

export async function listerProduits(): Promise<Produit[]> {
  const r = await pool.query(
    `SELECT "idProduit", "nomProduit", "prixUnitaire"::float8 AS "prixUnitaire"
       FROM produit
      ORDER BY "nomProduit"`
  );
  return r.rows;
}

export async function trouverProduit(idProduit: string): Promise<Produit | null> {
  const r = await pool.query(
    `SELECT "idProduit", "nomProduit", "prixUnitaire"::float8 AS "prixUnitaire"
       FROM produit
      WHERE "idProduit" = $1`,
    [idProduit]
  );
  return r.rows[0] ?? null;
}

// Vrai si un autre produit porte déjà ce nom (idExclu : le produit en cours de modification)
export async function existeNomProduit(nom: string, idExclu?: string): Promise<boolean> {
  const r = await pool.query(
    `SELECT 1 FROM produit
      WHERE UPPER("nomProduit") = UPPER($1)
        AND ($2::text IS NULL OR "idProduit" <> $2)`,
    [nom, idExclu ?? null]
  );
  return (r.rowCount ?? 0) > 0;
}

// Création avec un identifiant P-0001, P-0002... attribué sous verrou
export async function creerProduit(nom: string, prix: number): Promise<Produit> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT pg_advisory_xact_lock(hashtext('produit'))`);

    const suivant = await client.query(
      `SELECT COALESCE(MAX(CAST(SUBSTRING("idProduit" FROM '[0-9]+$') AS INTEGER)), 0) + 1 AS n
         FROM produit`
    );
    const idProduit = `P-${String(suivant.rows[0].n).padStart(4, '0')}`;

    const r = await client.query(
      `INSERT INTO produit ("idProduit", "nomProduit", "prixUnitaire")
       VALUES ($1, $2, $3)
       RETURNING "idProduit", "nomProduit", "prixUnitaire"::float8 AS "prixUnitaire"`,
      [idProduit, nom, prix]
    );

    await client.query('COMMIT');
    return r.rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function modifierProduit(idProduit: string, nom: string, prix: number): Promise<Produit | null> {
  const r = await pool.query(
    `UPDATE produit
        SET "nomProduit" = $2, "prixUnitaire" = $3
      WHERE "idProduit" = $1
      RETURNING "idProduit", "nomProduit", "prixUnitaire"::float8 AS "prixUnitaire"`,
    [idProduit, nom, prix]
  );
  return r.rows[0] ?? null;
}

// Peut échouer si le produit est utilisé (code 23503) : géré par le service
export async function supprimerProduit(idProduit: string): Promise<boolean> {
  const r = await pool.query(`DELETE FROM produit WHERE "idProduit" = $1`, [idProduit]);
  return (r.rowCount ?? 0) > 0;
}