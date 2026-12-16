using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace InfraPulse.Migrations
{
    /// <inheritdoc />
    public partial class SpatialAccess : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "permit_documents",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    Source = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    Digest = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    FileName = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Content = table.Column<byte[]>(type: "varbinary(max)", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_permit_documents", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "permit_policies",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    OrderId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Types = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    IssuerId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Lead = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Officer = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    GrantId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    GrantVersion = table.Column<int>(type: "int", nullable: false),
                    Reason = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_permit_policies", x => x.Id);
                    table.ForeignKey(
                        name: "FK_permit_policies_access_grants_GrantId",
                        column: x => x.GrantId,
                        principalTable: "access_grants",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_permit_policies_access_parties_IssuerId",
                        column: x => x.IssuerId,
                        principalTable: "access_parties",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_permit_policies_users_Lead",
                        column: x => x.Lead,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_permit_policies_users_Officer",
                        column: x => x.Officer,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_permit_policies_work_orders_OrderId",
                        column: x => x.OrderId,
                        principalTable: "work_orders",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "reservations",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    ProjectId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    OrderId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    OrderRevision = table.Column<int>(type: "int", nullable: false),
                    VendorId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Activity = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    SegmentId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    ExtentId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    MapRevision = table.Column<int>(type: "int", nullable: false),
                    Policy = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Region = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    ZoneId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    TimeZone = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Start = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    End = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Status = table.Column<string>(type: "nvarchar(24)", maxLength: 24, nullable: false),
                    Requester = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Lead = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    ParentId = table.Column<string>(type: "nvarchar(36)", nullable: true),
                    Reason = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Features = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Marker = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    OccupiedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    ClearedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    ClearedBy = table.Column<string>(type: "nvarchar(36)", nullable: true),
                    Clearance = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_reservations", x => x.Id);
                    table.CheckConstraint("CK_reservations", "[Start]<[End] AND [Status] IN ('REQUESTED','RESERVED','OCCUPIED','OVERRUN','RELEASED','CANCELLED','REPLACED')");
                    table.ForeignKey(
                        name: "FK_reservations_extent_revisions_ExtentId",
                        column: x => x.ExtentId,
                        principalTable: "extent_revisions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_reservations_extent_segments_SegmentId",
                        column: x => x.SegmentId,
                        principalTable: "extent_segments",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_reservations_projects_ProjectId",
                        column: x => x.ProjectId,
                        principalTable: "projects",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_reservations_reservations_ParentId",
                        column: x => x.ParentId,
                        principalTable: "reservations",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_reservations_users_ClearedBy",
                        column: x => x.ClearedBy,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_reservations_users_Lead",
                        column: x => x.Lead,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_reservations_users_Requester",
                        column: x => x.Requester,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_reservations_vendors_VendorId",
                        column: x => x.VendorId,
                        principalTable: "vendors",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_reservations_work_orders_OrderId",
                        column: x => x.OrderId,
                        principalTable: "work_orders",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_reservations_work_zones_ZoneId",
                        column: x => x.ZoneId,
                        principalTable: "work_zones",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "site_permits",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    ProjectId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    IssuerId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Reference = table.Column<string>(type: "nvarchar(84)", maxLength: 84, nullable: false),
                    Kind = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                    Edition = table.Column<int>(type: "int", nullable: false),
                    PreviousId = table.Column<string>(type: "nvarchar(36)", nullable: true),
                    VendorId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Activity = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Start = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    End = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Opens = table.Column<TimeOnly>(type: "time", nullable: false),
                    Closes = table.Column<TimeOnly>(type: "time", nullable: false),
                    TimeZone = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Conditions = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Lead = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Coordinator = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Verifier = table.Column<string>(type: "nvarchar(36)", nullable: true),
                    GrantId = table.Column<string>(type: "nvarchar(36)", nullable: true),
                    GrantVersion = table.Column<int>(type: "int", nullable: false),
                    SignedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    Reason = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    DocumentId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_site_permits", x => x.Id);
                    table.CheckConstraint("CK_site_permits", "[Start]<[End] AND [Opens]<>[Closes]");
                    table.ForeignKey(
                        name: "FK_site_permits_access_grants_GrantId",
                        column: x => x.GrantId,
                        principalTable: "access_grants",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_site_permits_access_parties_IssuerId",
                        column: x => x.IssuerId,
                        principalTable: "access_parties",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_site_permits_permit_documents_DocumentId",
                        column: x => x.DocumentId,
                        principalTable: "permit_documents",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_site_permits_projects_ProjectId",
                        column: x => x.ProjectId,
                        principalTable: "projects",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_site_permits_site_permits_PreviousId",
                        column: x => x.PreviousId,
                        principalTable: "site_permits",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_site_permits_users_Coordinator",
                        column: x => x.Coordinator,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_site_permits_users_Lead",
                        column: x => x.Lead,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_site_permits_users_Verifier",
                        column: x => x.Verifier,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_site_permits_vendors_VendorId",
                        column: x => x.VendorId,
                        principalTable: "vendors",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "emergency_events",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    BookingId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    SegmentId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Authority = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Officer = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Incident = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Until = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Recorded = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Reason = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Response = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Area = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Displaced = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    ReassessedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    ReassessedBy = table.Column<string>(type: "nvarchar(36)", nullable: true),
                    Decision = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_emergency_events", x => x.Id);
                    table.CheckConstraint("CK_emergency_events", "Incident<Until");
                    table.ForeignKey(
                        name: "FK_emergency_events_access_parties_Authority",
                        column: x => x.Authority,
                        principalTable: "access_parties",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_emergency_events_extent_segments_SegmentId",
                        column: x => x.SegmentId,
                        principalTable: "extent_segments",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_emergency_events_reservations_BookingId",
                        column: x => x.BookingId,
                        principalTable: "reservations",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_emergency_events_users_Officer",
                        column: x => x.Officer,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_emergency_events_users_ReassessedBy",
                        column: x => x.ReassessedBy,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "occupancy_events",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    BookingId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Edition = table.Column<int>(type: "int", nullable: false),
                    Kind = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    ActorId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    At = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Reason = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    PermitVersions = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_occupancy_events", x => x.Id);
                    table.ForeignKey(
                        name: "FK_occupancy_events_reservations_BookingId",
                        column: x => x.BookingId,
                        principalTable: "reservations",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_occupancy_events_users_ActorId",
                        column: x => x.ActorId,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "reservation_cells",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    BookingId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Resource = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_reservation_cells", x => x.Id);
                    table.ForeignKey(
                        name: "FK_reservation_cells_reservations_BookingId",
                        column: x => x.BookingId,
                        principalTable: "reservations",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "reservation_notices",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    BookingId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Recipient = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Kind = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Edition = table.Column<int>(type: "int", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_reservation_notices", x => x.Id);
                    table.ForeignKey(
                        name: "FK_reservation_notices_reservations_BookingId",
                        column: x => x.BookingId,
                        principalTable: "reservations",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_reservation_notices_users_Recipient",
                        column: x => x.Recipient,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "site_response_tasks",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    BookingId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    RelatedId = table.Column<string>(type: "nvarchar(36)", nullable: true),
                    Trigger = table.Column<string>(type: "nvarchar(90)", maxLength: 90, nullable: false),
                    Owner = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Due = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    EscalateAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Kind = table.Column<string>(type: "nvarchar(32)", maxLength: 32, nullable: false),
                    Status = table.Column<string>(type: "nvarchar(24)", maxLength: 24, nullable: false),
                    AcknowledgedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    RespondedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    Response = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    ActorId = table.Column<string>(type: "nvarchar(36)", nullable: true),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_site_response_tasks", x => x.Id);
                    table.ForeignKey(
                        name: "FK_site_response_tasks_reservations_BookingId",
                        column: x => x.BookingId,
                        principalTable: "reservations",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_site_response_tasks_reservations_RelatedId",
                        column: x => x.RelatedId,
                        principalTable: "reservations",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_site_response_tasks_users_ActorId",
                        column: x => x.ActorId,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_site_response_tasks_users_Owner",
                        column: x => x.Owner,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "permit_scopes",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    PermitId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    OrderId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    OrderRevision = table.Column<int>(type: "int", nullable: false),
                    ExtentId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    SegmentId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    MapRevision = table.Column<int>(type: "int", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_permit_scopes", x => x.Id);
                    table.ForeignKey(
                        name: "FK_permit_scopes_extent_revisions_ExtentId",
                        column: x => x.ExtentId,
                        principalTable: "extent_revisions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_permit_scopes_extent_segments_SegmentId",
                        column: x => x.SegmentId,
                        principalTable: "extent_segments",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_permit_scopes_site_permits_PermitId",
                        column: x => x.PermitId,
                        principalTable: "site_permits",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_permit_scopes_work_orders_OrderId",
                        column: x => x.OrderId,
                        principalTable: "work_orders",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "permit_uses",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    EventId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    PermitId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Edition = table.Column<int>(type: "int", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_permit_uses", x => x.Id);
                    table.ForeignKey(
                        name: "FK_permit_uses_occupancy_events_EventId",
                        column: x => x.EventId,
                        principalTable: "occupancy_events",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_permit_uses_site_permits_PermitId",
                        column: x => x.PermitId,
                        principalTable: "site_permits",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_emergency_events_Authority",
                table: "emergency_events",
                column: "Authority");

            migrationBuilder.CreateIndex(
                name: "IX_emergency_events_BookingId",
                table: "emergency_events",
                column: "BookingId");

            migrationBuilder.CreateIndex(
                name: "IX_emergency_events_Officer",
                table: "emergency_events",
                column: "Officer");

            migrationBuilder.CreateIndex(
                name: "IX_emergency_events_ReassessedBy",
                table: "emergency_events",
                column: "ReassessedBy");

            migrationBuilder.CreateIndex(
                name: "IX_emergency_events_SegmentId",
                table: "emergency_events",
                column: "SegmentId");

            migrationBuilder.CreateIndex(
                name: "IX_occupancy_events_ActorId",
                table: "occupancy_events",
                column: "ActorId");

            migrationBuilder.CreateIndex(
                name: "IX_occupancy_events_BookingId_Edition",
                table: "occupancy_events",
                columns: new[] { "BookingId", "Edition" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_permit_documents_Source_Digest",
                table: "permit_documents",
                columns: new[] { "Source", "Digest" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_permit_policies_GrantId",
                table: "permit_policies",
                column: "GrantId");

            migrationBuilder.CreateIndex(
                name: "IX_permit_policies_IssuerId",
                table: "permit_policies",
                column: "IssuerId");

            migrationBuilder.CreateIndex(
                name: "IX_permit_policies_Lead",
                table: "permit_policies",
                column: "Lead");

            migrationBuilder.CreateIndex(
                name: "IX_permit_policies_Officer",
                table: "permit_policies",
                column: "Officer");

            migrationBuilder.CreateIndex(
                name: "IX_permit_policies_OrderId",
                table: "permit_policies",
                column: "OrderId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_permit_scopes_ExtentId",
                table: "permit_scopes",
                column: "ExtentId");

            migrationBuilder.CreateIndex(
                name: "IX_permit_scopes_OrderId_SegmentId_MapRevision",
                table: "permit_scopes",
                columns: new[] { "OrderId", "SegmentId", "MapRevision" });

            migrationBuilder.CreateIndex(
                name: "IX_permit_scopes_PermitId_OrderId_SegmentId",
                table: "permit_scopes",
                columns: new[] { "PermitId", "OrderId", "SegmentId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_permit_scopes_SegmentId",
                table: "permit_scopes",
                column: "SegmentId");

            migrationBuilder.CreateIndex(
                name: "IX_permit_uses_EventId_PermitId",
                table: "permit_uses",
                columns: new[] { "EventId", "PermitId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_permit_uses_PermitId",
                table: "permit_uses",
                column: "PermitId");

            migrationBuilder.CreateIndex(
                name: "IX_reservation_cells_BookingId",
                table: "reservation_cells",
                column: "BookingId");

            migrationBuilder.CreateIndex(
                name: "IX_reservation_cells_Resource_BookingId",
                table: "reservation_cells",
                columns: new[] { "Resource", "BookingId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_reservation_notices_BookingId_Recipient_Edition",
                table: "reservation_notices",
                columns: new[] { "BookingId", "Recipient", "Edition" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_reservation_notices_Recipient",
                table: "reservation_notices",
                column: "Recipient");

            migrationBuilder.CreateIndex(
                name: "IX_reservations_ClearedBy",
                table: "reservations",
                column: "ClearedBy");

            migrationBuilder.CreateIndex(
                name: "IX_reservations_ExtentId",
                table: "reservations",
                column: "ExtentId");

            migrationBuilder.CreateIndex(
                name: "IX_reservations_Lead",
                table: "reservations",
                column: "Lead");

            migrationBuilder.CreateIndex(
                name: "IX_reservations_OrderId",
                table: "reservations",
                column: "OrderId");

            migrationBuilder.CreateIndex(
                name: "IX_reservations_ParentId",
                table: "reservations",
                column: "ParentId");

            migrationBuilder.CreateIndex(
                name: "IX_reservations_ProjectId_VendorId_Status",
                table: "reservations",
                columns: new[] { "ProjectId", "VendorId", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_reservations_Requester",
                table: "reservations",
                column: "Requester");

            migrationBuilder.CreateIndex(
                name: "IX_reservations_SegmentId",
                table: "reservations",
                column: "SegmentId");

            migrationBuilder.CreateIndex(
                name: "IX_reservations_Status_Start_End",
                table: "reservations",
                columns: new[] { "Status", "Start", "End" });

            migrationBuilder.CreateIndex(
                name: "IX_reservations_VendorId",
                table: "reservations",
                column: "VendorId");

            migrationBuilder.CreateIndex(
                name: "IX_reservations_ZoneId",
                table: "reservations",
                column: "ZoneId");

            migrationBuilder.CreateIndex(
                name: "IX_site_permits_Coordinator",
                table: "site_permits",
                column: "Coordinator");

            migrationBuilder.CreateIndex(
                name: "IX_site_permits_DocumentId",
                table: "site_permits",
                column: "DocumentId");

            migrationBuilder.CreateIndex(
                name: "IX_site_permits_GrantId",
                table: "site_permits",
                column: "GrantId");

            migrationBuilder.CreateIndex(
                name: "IX_site_permits_IssuerId_Reference_Edition",
                table: "site_permits",
                columns: new[] { "IssuerId", "Reference", "Edition" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_site_permits_Lead",
                table: "site_permits",
                column: "Lead");

            migrationBuilder.CreateIndex(
                name: "IX_site_permits_PreviousId",
                table: "site_permits",
                column: "PreviousId",
                unique: true,
                filter: "[PreviousId] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_site_permits_ProjectId",
                table: "site_permits",
                column: "ProjectId");

            migrationBuilder.CreateIndex(
                name: "IX_site_permits_Status_End",
                table: "site_permits",
                columns: new[] { "Status", "End" });

            migrationBuilder.CreateIndex(
                name: "IX_site_permits_VendorId",
                table: "site_permits",
                column: "VendorId");

            migrationBuilder.CreateIndex(
                name: "IX_site_permits_Verifier",
                table: "site_permits",
                column: "Verifier");

            migrationBuilder.CreateIndex(
                name: "IX_site_response_tasks_ActorId",
                table: "site_response_tasks",
                column: "ActorId");

            migrationBuilder.CreateIndex(
                name: "IX_site_response_tasks_BookingId_Trigger",
                table: "site_response_tasks",
                columns: new[] { "BookingId", "Trigger" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_site_response_tasks_Owner_Status_Due",
                table: "site_response_tasks",
                columns: new[] { "Owner", "Status", "Due" });

            migrationBuilder.CreateIndex(
                name: "IX_site_response_tasks_RelatedId",
                table: "site_response_tasks",
                column: "RelatedId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "emergency_events");

            migrationBuilder.DropTable(
                name: "permit_policies");

            migrationBuilder.DropTable(
                name: "permit_scopes");

            migrationBuilder.DropTable(
                name: "permit_uses");

            migrationBuilder.DropTable(
                name: "reservation_cells");

            migrationBuilder.DropTable(
                name: "reservation_notices");

            migrationBuilder.DropTable(
                name: "site_response_tasks");

            migrationBuilder.DropTable(
                name: "occupancy_events");

            migrationBuilder.DropTable(
                name: "site_permits");

            migrationBuilder.DropTable(
                name: "reservations");

            migrationBuilder.DropTable(
                name: "permit_documents");
        }
    }
}
