using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace InfraPulse.Migrations
{
    /// <inheritdoc />
    public partial class ExecutionLinks : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_crew_shifts_ItemId",
                table: "crew_shifts");

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "Closed",
                table: "crew_shifts",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "Edition",
                table: "crew_shifts",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "Opened",
                table: "crew_shifts",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "WorkDay",
                table: "crew_shifts",
                type: "date",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "execution_bindings",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    BookingId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    LineId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    ProjectId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    VendorId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    ManagerGrant = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    GrantRevision = table.Column<int>(type: "int", nullable: false),
                    Ended = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    LastReason = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_execution_bindings", x => x.Id);
                    table.ForeignKey(
                        name: "FK_execution_bindings_access_grants_ManagerGrant",
                        column: x => x.ManagerGrant,
                        principalTable: "access_grants",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_execution_bindings_boq_lines_LineId",
                        column: x => x.LineId,
                        principalTable: "boq_lines",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_execution_bindings_dispatch_items_Id",
                        column: x => x.Id,
                        principalTable: "dispatch_items",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_execution_bindings_projects_ProjectId",
                        column: x => x.ProjectId,
                        principalTable: "projects",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_execution_bindings_reservations_BookingId",
                        column: x => x.BookingId,
                        principalTable: "reservations",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_execution_bindings_vendors_VendorId",
                        column: x => x.VendorId,
                        principalTable: "vendors",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "work_intervals",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    ItemId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    ActorId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    BeginAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    StopAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                    StartReason = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    StopReason = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Revision = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_work_intervals", x => x.Id);
                    table.CheckConstraint("CK_work_interval", "StopAt IS NULL OR StopAt>=BeginAt");
                    table.ForeignKey(
                        name: "FK_work_intervals_execution_bindings_ItemId",
                        column: x => x.ItemId,
                        principalTable: "execution_bindings",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_work_intervals_users_ActorId",
                        column: x => x.ActorId,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_crew_shifts_ItemId_WorkDay_Edition",
                table: "crew_shifts",
                columns: new[] { "ItemId", "WorkDay", "Edition" },
                unique: true,
                filter: "[WorkDay] IS NOT NULL");

            migrationBuilder.AddCheckConstraint(
                name: "CK_shift_report",
                table: "crew_shifts",
                sql: "WorkDay IS NULL OR (Edition IS NOT NULL AND Edition>0 AND Quantity>=0 AND IdleMinutes>=0 AND Opened IS NOT NULL AND Closed IS NOT NULL AND Closed>=Opened)");

            migrationBuilder.CreateIndex(
                name: "IX_execution_bindings_BookingId",
                table: "execution_bindings",
                column: "BookingId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_execution_bindings_LineId",
                table: "execution_bindings",
                column: "LineId");

            migrationBuilder.CreateIndex(
                name: "IX_execution_bindings_ManagerGrant",
                table: "execution_bindings",
                column: "ManagerGrant");

            migrationBuilder.CreateIndex(
                name: "IX_execution_bindings_ProjectId_VendorId",
                table: "execution_bindings",
                columns: new[] { "ProjectId", "VendorId" });

            migrationBuilder.CreateIndex(
                name: "IX_execution_bindings_VendorId",
                table: "execution_bindings",
                column: "VendorId");

            migrationBuilder.CreateIndex(
                name: "IX_work_intervals_ActorId",
                table: "work_intervals",
                column: "ActorId");

            migrationBuilder.CreateIndex(
                name: "IX_work_intervals_ItemId",
                table: "work_intervals",
                column: "ItemId",
                unique: true,
                filter: "[StopAt] IS NULL");

            migrationBuilder.CreateIndex(
                name: "IX_work_intervals_ItemId_BeginAt",
                table: "work_intervals",
                columns: new[] { "ItemId", "BeginAt" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "work_intervals");

            migrationBuilder.DropTable(
                name: "execution_bindings");

            migrationBuilder.DropIndex(
                name: "IX_crew_shifts_ItemId_WorkDay_Edition",
                table: "crew_shifts");

            migrationBuilder.DropCheckConstraint(
                name: "CK_shift_report",
                table: "crew_shifts");

            migrationBuilder.DropColumn(
                name: "Closed",
                table: "crew_shifts");

            migrationBuilder.DropColumn(
                name: "Edition",
                table: "crew_shifts");

            migrationBuilder.DropColumn(
                name: "Opened",
                table: "crew_shifts");

            migrationBuilder.DropColumn(
                name: "WorkDay",
                table: "crew_shifts");

            migrationBuilder.CreateIndex(
                name: "IX_crew_shifts_ItemId",
                table: "crew_shifts",
                column: "ItemId");
        }
    }
}
