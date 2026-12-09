-- Creates DayBrief's tables. Paste into your Postgres provider's SQL editor (Neon: Postgres database → SQL Editor) and run once, on an empty database.
-- Generated from prisma/schema.prisma with: npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script
-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "Task" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'Personal',
    "due" TEXT,
    "repeat" TEXT NOT NULL DEFAULT 'none',
    "notes" TEXT,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "doneAt" TIMESTAMP(3),
    "lastDone" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Task_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobApplication" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "company" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "appliedOn" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'LinkedIn',
    "status" TEXT NOT NULL DEFAULT 'Applied',
    "prEligible" BOOLEAN NOT NULL DEFAULT false,
    "noc" TEXT,
    "link" TEXT,
    "notes" TEXT,
    "gmailId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JobApplication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrRole" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "noc" TEXT,
    "teer" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PrRole_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrPathway" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Researching',
    "summary" TEXT,
    "steps" TEXT,
    "link" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PrPathway_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrNote" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PrNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KeyDate" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KeyDate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkPeriod" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "employer" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "teer" TEXT NOT NULL DEFAULT '1',
    "start" TEXT NOT NULL,
    "end" TEXT,
    "hoursPerWeek" DOUBLE PRECISION NOT NULL DEFAULT 40,
    "selfEmployed" BOOLEAN NOT NULL DEFAULT false,
    "student" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkPeriod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Setting" (
    "ownerId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,

    CONSTRAINT "Setting_pkey" PRIMARY KEY ("ownerId","key")
);

-- CreateTable
CREATE TABLE "DemoSession" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DemoSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Task_ownerId_done_due_idx" ON "Task"("ownerId", "done", "due");

-- CreateIndex
CREATE INDEX "JobApplication_ownerId_appliedOn_idx" ON "JobApplication"("ownerId", "appliedOn");

-- CreateIndex
CREATE UNIQUE INDEX "JobApplication_ownerId_gmailId_key" ON "JobApplication"("ownerId", "gmailId");

-- CreateIndex
CREATE INDEX "PrRole_ownerId_idx" ON "PrRole"("ownerId");

-- CreateIndex
CREATE INDEX "PrPathway_ownerId_idx" ON "PrPathway"("ownerId");

-- CreateIndex
CREATE INDEX "PrNote_ownerId_idx" ON "PrNote"("ownerId");

-- CreateIndex
CREATE INDEX "KeyDate_ownerId_idx" ON "KeyDate"("ownerId");

-- CreateIndex
CREATE INDEX "WorkPeriod_ownerId_idx" ON "WorkPeriod"("ownerId");

