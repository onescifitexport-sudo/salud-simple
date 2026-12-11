CREATE TABLE `userSyncStates` (
        `userId` int NOT NULL,
        `payload` text NOT NULL,
        `version` int NOT NULL DEFAULT 1,
        `createdAt` timestamp NOT NULL DEFAULT (now()),
        `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT `userSyncStates_userId_unique` UNIQUE(`userId`)
);

CREATE TABLE `auditLogs` (
        `id` int AUTO_INCREMENT NOT NULL,
        `userId` int,
        `action` varchar(64) NOT NULL,
        `meta` text,
        `createdAt` timestamp NOT NULL DEFAULT (now()),
        CONSTRAINT `auditLogs_id` PRIMARY KEY(`id`)
);
