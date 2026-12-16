using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace InfraPulse.Migrations
{
    /// <inheritdoc />
    public partial class DispatchShifts : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "contractor_profiles",
                columns: table => new
                {
                    VendorId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Trade = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Years = table.Column<int>(type: "int", nullable: false),
                    Workforce = table.Column<int>(type: "int", nullable: false),
                    Equipment = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Version = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_contractor_profiles", x => x.VendorId);
                    table.ForeignKey(
                        name: "FK_contractor_profiles_vendors_VendorId",
                        column: x => x.VendorId,
                        principalTable: "vendors",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "site_packages",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    ProjectId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    VendorId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    DepartmentId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Activity = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Drawing = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Specification = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Amount = table.Column<decimal>(type: "decimal(19,2)", precision: 19, scale: 2, nullable: false),
                    Unit = table.Column<string>(type: "nvarchar(max)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_site_packages", x => x.Id);
                    table.ForeignKey(
                        name: "FK_site_packages_access_parties_DepartmentId",
                        column: x => x.DepartmentId,
                        principalTable: "access_parties",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_site_packages_projects_ProjectId",
                        column: x => x.ProjectId,
                        principalTable: "projects",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_site_packages_vendors_VendorId",
                        column: x => x.VendorId,
                        principalTable: "vendors",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "dispatch_items",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    PackageId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    ZoneId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    AssignmentId = table.Column<string>(type: "nvarchar(36)", nullable: true),
                    OrderId = table.Column<string>(type: "nvarchar(36)", nullable: true),
                    PermitRef = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    MapDigest = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    From = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Until = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    PermitFrom = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    PermitUntil = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    Booking = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Conflict = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Hold = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    AcceptedBy = table.Column<string>(type: "nvarchar(36)", nullable: true),
                    Started = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    Paused = table.Column<bool>(type: "bit", nullable: false),
                    Quantity = table.Column<decimal>(type: "decimal(12,2)", precision: 12, scale: 2, nullable: false),
                    Version = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_dispatch_items", x => x.Id);
                    table.ForeignKey(
                        name: "FK_dispatch_items_site_packages_PackageId",
                        column: x => x.PackageId,
                        principalTable: "site_packages",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_dispatch_items_users_AcceptedBy",
                        column: x => x.AcceptedBy,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_dispatch_items_work_assignments_AssignmentId",
                        column: x => x.AssignmentId,
                        principalTable: "work_assignments",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_dispatch_items_work_orders_OrderId",
                        column: x => x.OrderId,
                        principalTable: "work_orders",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_dispatch_items_work_zones_ZoneId",
                        column: x => x.ZoneId,
                        principalTable: "work_zones",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "crew_shifts",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    ItemId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    AuthorId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    PriorId = table.Column<string>(type: "nvarchar(36)", nullable: true),
                    CorrectsId = table.Column<string>(type: "nvarchar(36)", nullable: true),
                    SupervisorId = table.Column<string>(type: "nvarchar(36)", nullable: true),
                    Feedback = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Reviewed = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    At = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    State = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Quantity = table.Column<decimal>(type: "decimal(12,2)", precision: 12, scale: 2, nullable: false),
                    Crew = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Plant = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Batch = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Weather = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Obstruction = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Handover = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    IdleMinutes = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_crew_shifts", x => x.Id);
                    table.ForeignKey(
                        name: "FK_crew_shifts_crew_shifts_CorrectsId",
                        column: x => x.CorrectsId,
                        principalTable: "crew_shifts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_crew_shifts_crew_shifts_PriorId",
                        column: x => x.PriorId,
                        principalTable: "crew_shifts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_crew_shifts_dispatch_items_ItemId",
                        column: x => x.ItemId,
                        principalTable: "dispatch_items",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_crew_shifts_users_AuthorId",
                        column: x => x.AuthorId,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_crew_shifts_users_SupervisorId",
                        column: x => x.SupervisorId,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "scope_changes",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ItemId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    AuthorId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false),
                    Extra = table.Column<decimal>(type: "decimal(12,2)", precision: 12, scale: 2, nullable: false),
                    Reason = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    OfficerId = table.Column<string>(type: "nvarchar(36)", nullable: true),
                    Instruction = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    State = table.Column<string>(type: "nvarchar(max)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_scope_changes", x => x.Id);
                    table.ForeignKey(
                        name: "FK_scope_changes_dispatch_items_ItemId",
                        column: x => x.ItemId,
                        principalTable: "dispatch_items",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_scope_changes_users_AuthorId",
                        column: x => x.AuthorId,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_scope_changes_users_OfficerId",
                        column: x => x.OfficerId,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "site_events",
                columns: table => new
                {
                    Id = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ItemId = table.Column<string>(type: "nvarchar(36)", nullable: true),
                    ActorId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    GrantId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    GrantRevision = table.Column<int>(type: "int", nullable: false),
                    Subject = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Operation = table.Column<string>(type: "nvarchar(72)", maxLength: 72, nullable: false),
                    Digest = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Reference = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Action = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Detail = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Version = table.Column<int>(type: "int", nullable: false),
                    Status = table.Column<int>(type: "int", nullable: false),
                    At = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_site_events", x => x.Id);
                    table.ForeignKey(
                        name: "FK_site_events_access_grants_GrantId",
                        column: x => x.GrantId,
                        principalTable: "access_grants",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_site_events_dispatch_items_ItemId",
                        column: x => x.ItemId,
                        principalTable: "dispatch_items",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_site_events_users_ActorId",
                        column: x => x.ActorId,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "site_milestones",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ItemId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Check = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Due = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_site_milestones", x => x.Id);
                    table.ForeignKey(
                        name: "FK_site_milestones_dispatch_items_ItemId",
                        column: x => x.ItemId,
                        principalTable: "dispatch_items",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "stage_gates",
                columns: table => new
                {
                    ItemId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    PriorId = table.Column<string>(type: "nvarchar(36)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_stage_gates", x => new { x.ItemId, x.PriorId });
                    table.ForeignKey(
                        name: "FK_stage_gates_dispatch_items_ItemId",
                        column: x => x.ItemId,
                        principalTable: "dispatch_items",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_stage_gates_dispatch_items_PriorId",
                        column: x => x.PriorId,
                        principalTable: "dispatch_items",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "site_notices",
                columns: table => new
                {
                    Id = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    EventId = table.Column<long>(type: "bigint", nullable: false),
                    RecipientId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    ReadAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    ResolvedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_site_notices", x => x.Id);
                    table.ForeignKey(
                        name: "FK_site_notices_site_events_EventId",
                        column: x => x.EventId,
                        principalTable: "site_events",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_site_notices_users_RecipientId",
                        column: x => x.RecipientId,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_crew_shifts_AuthorId",
                table: "crew_shifts",
                column: "AuthorId");

            migrationBuilder.CreateIndex(
                name: "IX_crew_shifts_CorrectsId",
                table: "crew_shifts",
                column: "CorrectsId",
                unique: true,
                filter: "[CorrectsId] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_crew_shifts_ItemId",
                table: "crew_shifts",
                column: "ItemId");

            migrationBuilder.CreateIndex(
                name: "IX_crew_shifts_PriorId",
                table: "crew_shifts",
                column: "PriorId");

            migrationBuilder.CreateIndex(
                name: "IX_crew_shifts_SupervisorId",
                table: "crew_shifts",
                column: "SupervisorId");

            migrationBuilder.CreateIndex(
                name: "IX_dispatch_items_AcceptedBy",
                table: "dispatch_items",
                column: "AcceptedBy");

            migrationBuilder.CreateIndex(
                name: "IX_dispatch_items_AssignmentId",
                table: "dispatch_items",
                column: "AssignmentId",
                unique: true,
                filter: "[AssignmentId] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_dispatch_items_OrderId",
                table: "dispatch_items",
                column: "OrderId");

            migrationBuilder.CreateIndex(
                name: "IX_dispatch_items_PackageId_ZoneId",
                table: "dispatch_items",
                columns: new[] { "PackageId", "ZoneId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_dispatch_items_ZoneId",
                table: "dispatch_items",
                column: "ZoneId");

            migrationBuilder.CreateIndex(
                name: "IX_scope_changes_AuthorId",
                table: "scope_changes",
                column: "AuthorId");

            migrationBuilder.CreateIndex(
                name: "IX_scope_changes_ItemId_Revision",
                table: "scope_changes",
                columns: new[] { "ItemId", "Revision" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_scope_changes_OfficerId",
                table: "scope_changes",
                column: "OfficerId");

            migrationBuilder.CreateIndex(
                name: "IX_site_events_ActorId_Operation",
                table: "site_events",
                columns: new[] { "ActorId", "Operation" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_site_events_GrantId",
                table: "site_events",
                column: "GrantId");

            migrationBuilder.CreateIndex(
                name: "IX_site_events_ItemId",
                table: "site_events",
                column: "ItemId");

            migrationBuilder.CreateIndex(
                name: "IX_site_milestones_ItemId",
                table: "site_milestones",
                column: "ItemId");

            migrationBuilder.CreateIndex(
                name: "IX_site_notices_EventId_RecipientId",
                table: "site_notices",
                columns: new[] { "EventId", "RecipientId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_site_notices_RecipientId",
                table: "site_notices",
                column: "RecipientId");

            migrationBuilder.CreateIndex(
                name: "IX_site_packages_DepartmentId",
                table: "site_packages",
                column: "DepartmentId");

            migrationBuilder.CreateIndex(
                name: "IX_site_packages_ProjectId",
                table: "site_packages",
                column: "ProjectId");

            migrationBuilder.CreateIndex(
                name: "IX_site_packages_VendorId",
                table: "site_packages",
                column: "VendorId");

            migrationBuilder.CreateIndex(
                name: "IX_stage_gates_PriorId",
                table: "stage_gates",
                column: "PriorId");
            migrationBuilder.Sql("CREATE TRIGGER dbo.site_events_immutable ON dbo.site_events INSTEAD OF UPDATE,DELETE AS BEGIN THROW 51000, 'Site events are append-only', 1; END");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "contractor_profiles");

            migrationBuilder.DropTable(
                name: "crew_shifts");

            migrationBuilder.DropTable(
                name: "scope_changes");

            migrationBuilder.DropTable(
                name: "site_milestones");

            migrationBuilder.DropTable(
                name: "site_notices");

            migrationBuilder.DropTable(
                name: "stage_gates");

            migrationBuilder.DropTable(
                name: "site_events");

            migrationBuilder.DropTable(
                name: "dispatch_items");

            migrationBuilder.DropTable(
                name: "site_packages");
        }
    }
}
