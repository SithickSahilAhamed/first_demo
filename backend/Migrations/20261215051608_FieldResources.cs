using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace InfraPulse.Migrations
{
    /// <inheritdoc />
    public partial class FieldResources : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "plant_units",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    VendorId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Name = table.Column<string>(type: "nvarchar(max)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_plant_units", x => x.Id);
                    table.ForeignKey(
                        name: "FK_plant_units_vendors_VendorId",
                        column: x => x.VendorId,
                        principalTable: "vendors",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "site_deliveries",
                columns: table => new
                {
                    Id = table.Column<string>(type: "nvarchar(36)", maxLength: 36, nullable: false),
                    ItemId = table.Column<string>(type: "nvarchar(36)", nullable: false),
                    Material = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Batch = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    Unit = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Quantity = table.Column<decimal>(type: "decimal(12,2)", precision: 12, scale: 2, nullable: false),
                    Received = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    ReceiverId = table.Column<string>(type: "nvarchar(36)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_site_deliveries", x => x.Id);
                    table.ForeignKey(
                        name: "FK_site_deliveries_dispatch_items_ItemId",
                        column: x => x.ItemId,
                        principalTable: "dispatch_items",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_site_deliveries_users_ReceiverId",
                        column: x => x.ReceiverId,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_plant_units_VendorId",
                table: "plant_units",
                column: "VendorId");

            migrationBuilder.CreateIndex(
                name: "IX_site_deliveries_ItemId_Batch",
                table: "site_deliveries",
                columns: new[] { "ItemId", "Batch" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_site_deliveries_ReceiverId",
                table: "site_deliveries",
                column: "ReceiverId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "plant_units");

            migrationBuilder.DropTable(
                name: "site_deliveries");
        }
    }
}
