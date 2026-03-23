-- Scripts d'optimisation de la base de données Eventik

-- 1. Index pour accélérer la recherche des événements par organisateur
CREATE INDEX idx_organisateur ON evenements(identifiant_organisateur);

-- 2. Index pour accélérer le tri et le filtrage par date (très utilisé sur Home)
CREATE INDEX idx_date_debut ON evenements(date_heure_debut);

-- 3. Index pour les filtres de statut
CREATE INDEX idx_statut ON evenements(statut);

-- 4. Index sur les types de billets par événement
CREATE INDEX idx_billet_evenement ON types_billet(identifiant_evenement);
