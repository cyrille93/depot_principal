-- Suivi anonyme des installations de l'application (PWA), par appareil
DO $$ BEGIN
    CREATE TYPE "PlateformeApp" AS ENUM ('ANDROID', 'IOS', 'AUTRE');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "InstallationApp" (
    "id" TEXT NOT NULL,
    "appareilId" TEXT NOT NULL,
    "plateforme" "PlateformeApp" NOT NULL DEFAULT 'AUTRE',
    "premiereOuverture" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "derniereOuverture" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nbOuvertures" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "InstallationApp_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "InstallationApp_appareilId_key" ON "InstallationApp"("appareilId");
CREATE INDEX IF NOT EXISTS "InstallationApp_premiereOuverture_idx" ON "InstallationApp"("premiereOuverture");
