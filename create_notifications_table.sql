-- Script pour créer la table notifications si elle n'existe pas
CREATE TABLE IF NOT EXISTS `notifications` (
  `identifiant` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT,
  `utilisateur_id` bigint(20) UNSIGNED NOT NULL,
  `type` enum('ACHAT','INFO','ALERTE','SUCCES') NOT NULL DEFAULT 'INFO',
  `titre` varchar(150) NOT NULL,
  `message` text NOT NULL,
  `est_lu` tinyint(1) NOT NULL DEFAULT 0,
  `date_creation` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`identifiant`),
  KEY `idx_notif_user_lu` (`utilisateur_id`, `est_lu`),
  CONSTRAINT `fk_notif_utilisateur` FOREIGN KEY (`utilisateur_id`) REFERENCES `utilisateurs` (`identifiant`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
