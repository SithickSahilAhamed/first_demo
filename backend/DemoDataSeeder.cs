using Microsoft.EntityFrameworkCore;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

internal static class DemoDataSeeder {
    static readonly string[] Authorities={
        "Harbour Municipal Corporation","Southern Public Works Directorate","Vaigai Water Supply Board",
        "Peninsula Electricity Distribution Board","Western Highways Directorate","Greenway Smart City Development Authority"};
    static readonly string[] Departments={"Street Works","Utility Coordination","Capital Works","Drainage","Distribution","Treatment","Underground Networks","Grid Renewal","Highway Maintenance","Bridges","Urban Mobility","Public Realm"};
    static readonly string[] Names={
        "MetroCore Earthmovers","AquaLine Pipeline Solutions","BlueRiver Civil Infrastructure","SouthGrid Roadworks","TerraBuild Engineering",
        "PrimeVolt Electrical Projects","UrbanFlow Drainage Systems","RiverGate Material Suppliers","GreenStone Construction","Horizon Asphalt Works",
        "Summit Plant Hire","Shoreline Materials Lab","Coral Ridge Excavation","Delta Pipe Networks","CivicSpan Concrete","Granite Lane Roads",
        "Coastline Marking Works","CedarGrid Power","Monsoon Drainage","Mango Grove Aggregates","Keystone Plant Rentals","Meridian Test House",
        "Ghat Pass Road Care","Harbour Trench Services","EastArch Civil Works"};
    static readonly int[] Trades={0,1,2,3,4,5,6,7,8,3,9,10,0,1,8,3,4,5,6,7,9,10,4,0,8};
    static readonly string[] Activities={"Excavation","Pipeline installation","Backfilling and compaction","Road resurfacing","Road markings and restoration","Electrical works","Drainage construction","Material supply","Concrete works","Equipment rental","Quality testing"};
    static readonly string[] Plant={"Tracked excavator","Pipe lifting cradle","Plate compactor","Asphalt paver","Line striping machine","Cable drum trailer","Drain cutter","Aggregate tipper","Concrete mixer","Site crane","Density gauge"};
    static readonly string[] Checks={"Depth and shoring","Joint alignment and pressure","Density report by layer","Thickness and surface finish","Width and reflectivity","Insulation and continuity","Invert level and flow","Batch and grade","Cube strength","Load certificate","Calibration and traceability"};
    static readonly string[] Representatives={"Ravi Menon","Anu Roy","Dev Iyer","Banu Devi","Surya Lal","Ajay Shah","Gita Sen","Mira Pal","Anil Nair","Leela Das","Anita Rao","Kiran Soni","Pooja Roy","Sanjay Gill","Sonal Bhat","Naveen Paul","Rani Nair","Arjun Dey","Devi Mani","Sumit Jain","Ritu Shah","Lakshya Bose","Seema Rao","Vijay Raj","Deepa Seth"};
    static readonly (string city,string state,string pin,double lat,double lon,string name,int dept,int budget,int days,int first,int next)[] Portfolio={
        ("Mumbai","Maharashtra","400001",18.933,72.835,"Mumbai Central Utility Corridor Improvement (Demonstration Project)",0,250,120,0,1),
        ("Mumbai","Maharashtra","400001",18.951,72.847,"Municipal Water Pipeline and Road Restoration",1,165,120,23,3),
        ("Chennai","Tamil Nadu","600001",13.09,80.28,"Stormwater Drain Construction",3,180,90,6,8),
        ("Madurai","Tamil Nadu","625001",9.92,78.12,"Underground Electricity Cable Installation",6,95,60,5,2),
        ("Coimbatore","Tamil Nadu","641001",11.01,76.96,"Municipal Road Resurfacing",8,320,150,9,4),
        ("Theni","Tamil Nadu","625531",10.01,77.48,"Drinking Water Distribution Improvement",4,125,100,13,2),
        ("Pune","Maharashtra","411001",18.53,73.87,"Station Road Pavement Renewal",0,208,120,15,16),
        ("Kochi","Kerala","682001",9.96,76.24,"Harbour Surface Drain Renewal",3,156,90,18,14),
        ("Mysuru","Karnataka","570001",12.31,76.65,"Market Street Walkway Reconstruction",11,85,75,8,4),
        ("Salem","Tamil Nadu","636001",11.65,78.16,"Ring Road Shoulder Rehabilitation",8,238,120,3,22),
        ("Nashik","Maharashtra","422001",20.0,73.79,"East Bank Supply Main",4,175,110,1,2),
        ("Surat","Gujarat","395003",21.19,72.83,"Industrial Feeder Cable Renewal",7,267,100,17,2),
        ("Jaipur","Rajasthan","302001",26.91,75.79,"Bus Lane Resurfacing",10,144,90,9,16),
        ("Bhopal","Madhya Pradesh","462001",23.26,77.4,"Northern Culvert Reconstruction",9,202,130,12,14),
        ("Kolkata","West Bengal","700001",22.57,88.35,"Civic Square Drainage Improvements",2,174,110,6,8),
        ("Bengaluru","Karnataka","560001",12.97,77.59,"Pedestrian Crossing Restoration",10,132,80,15,22),
        ("Kozhikode","Kerala","673001",11.25,75.78,"Coastal Treatment Plant Outfall",5,185,130,13,8),
        ("Nagpur","Maharashtra","440001",21.15,79.08,"Depot Access Road Repairs",2,94,80,3,4),
        ("Vadodara","Gujarat","390001",22.31,73.18,"West Substation Cable Ducts",6,198,120,5,14),
        ("Hyderabad","Telangana","500001",17.38,78.47,"School Street Road Safety Upgrade",11,115,90,9,22)};
    public static async Task Seed(InfraDb db){
        if(!Bootstrap.Demo)throw new InvalidOperationException();
        await using var tx=await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable);
        if(await db.SystemMetadata.AnyAsync(s=>s.Key=="S06-demo-v1")){
            Console.WriteLine("Dataset already installed. No changes.");return;
        }
        if(await db.Users.AnyAsync()||await db.Projects.AnyAsync())throw new InvalidOperationException("Target must be empty");
        var key=Environment.GetEnvironmentVariable("S06_SEED_KEY")??throw new InvalidOperationException();
        var today=DateTimeOffset.ParseExact(Environment.GetEnvironmentVariable("S06_EPOCH")!,"yyyy-MM-dd",null,System.Globalization.DateTimeStyles.AssumeUniversal);
        var created=today.AddDays(-55);
        var users=new Dictionary<string,UsersRow>();
        void User(string id,string name,string role,string station,string department){
            var raw=Convert.ToBase64String(HMACSHA256.HashData(Convert.FromBase64String(key),Encoding.UTF8.GetBytes(id)));
            var u=new UsersRow{Id=id,FullName=name,Role=role,Email=id+"@demo.invalid",Department=department,DutyStation=station,
                Status="ACTIVE",CreatedAt=created,UpdatedAt=created,PasswordHash=BCrypt.Net.BCrypt.HashPassword(raw,10)};
            db.Add(u);users.Add(id,u);
        }
        void Grant(string id,string party,string? project,string action,string duty){
            var tag=id+"-"+(project??"all");
            db.Add(new AccessGrant{Id="g-"+tag,UserId=id,PartyId=party,ProjectId=project,Scope=project==null?"PLATFORM":"PROJECT",
                Action=action,Role=users[id].Role,Duty=duty,ValidFrom=created,ValidTo=today.AddYears(1),IssuerId=id=="nila"?"karthik":"nila",ApprovalRef=(duty=="Planner"?"PLAN-":"QA-")+tag});
        }
        for(int i=0;i<6;i++){
            db.Add(new Party{Id="org"+i,Name=Authorities[i],Kind="AUTHORITY"});
            for(int j=i*2;j<i*2+2;j++)db.Add(new Party{Id="dept"+j,ParentId="org"+i,Name=Departments[j],Kind="DEPARTMENT"});
        }
        User("nila","Nila Raman","PLATFORM_ADMIN","Platform registry","Registry");
        User("karthik","Karthik Rajan","PLATFORM_ADMIN","Platform registry","Registry");
        Grant("nila","org0",null,"ADMIN","Registry");Grant("karthik","org0",null,"ADMIN","Registry");
        string[] leads={"Arun Kumar","Priya Narayanan","Senthil Murugan","Kavitha Rajendran","Mohammed Faizal","Divya Shah"};
        string[] engineers={"Meera Krishnan","Deepak Kumar","Swathi Raj","Vignesh Prabhu","Aishwarya Devi","Rohit Malhotra"};
        string[] finance={"Iqbal Ahmed","Lakshmi Narayanan","Joseph Thomas","Harini Selvam","Rekha Bose","Dinesh Varma"};
        string[] supervisors={"Farah Ali","Anand Das","Sujata Nair","Mohan Rao","Kavi Menon","Kajal Paul"};
        string[] officers={"Sana Iyer","Rajan Singh","Vimal Raj","Nita Bhat","Tara Jain","Prakash Sen"};
        string[] approvers={"Neel Joshi","Riya Ghosh","Hari Shah","Vinay Lal","Roshni Dev","Nandita Banu"};
        string Alias(string name)=>name.Split(' ')[0].ToLowerInvariant();
        for(int i=0;i<6;i++){
            void Official(string name,string role,string title)=>User(Alias(name),name,role,Authorities[i],title);
            Official(leads[i],"PROJECT_MANAGER","Planning");Official(engineers[i],"FIELD_ENGINEER","Inspection");
            Official(finance[i],"FINANCE_OFFICER","Accounts");Official(supervisors[i],"FIELD_ENGINEER","Site supervision");
            Official(officers[i],"PROJECT_MANAGER","Contract authority");Official(approvers[i],"FINANCE_OFFICER","Financial authority");
        }
        for(int i=0;i<25;i++){
            var v="VEN-"+(i+1).ToString("0000");var person=Representatives[i];var alias=Alias(person);
            var loc=Portfolio[i%20];var trade=Trades[i];
            User(alias,person,"VENDOR",Names[i],Activities[trade]);
            db.Add(new VendorsRow{Id=v,VendorCode=v,CompanyName=Names[i],ContactPerson=person,Email=users[alias].Email,UserId=alias,
                Status=i==23?"VERIFIED":i==24?"PENDING_VERIFICATION":i==21?"SUSPENDED":"ACTIVE",AddressLine=$"Demo industrial estate, Plot {i+10}",
                City=loc.city,State=loc.state,Pincode=loc.pin,CreatedAt=created,CreatedBy="nila",PhoneNumber=$"DEMO-{100+i}",RegistrationNumber="FICTION-"+v});
            for(int n=1;n<=1+i%4;n++) db.Add(new PlantUnit{Id=v+"-EQ"+n,VendorId=v,Name=Plant[trade]});
            db.Add(new ContractorProfile{VendorId=v,Trade=Activities[trade],Equipment=Plant[trade]+" · "+(1+i%4)+(i%4==0?" unit":" units"),Years=2+i%16,Workforce=12+i*3});
            db.Add(new Party{Id="party-"+v,Name=Names[i],Kind="VENDOR",VendorId=v});
            for(int k=0;k<4;k++){
                var w=$"WR-{i:00}-{k}";
                db.Add(new WorkersRow{Id=w,WorkerCode=w,FullName=new[]{"Akash","Sita","Venu","Nila"}[k]+" "+person.Split(' ')[1]+" "+(char)('A'+i),
                    MobileNumber="DEMO-"+w,CurrentStatus="REGISTERED",JobRole=k==0?"Crew lead":Activities[trade],CreatedBy=alias,CreatedAt=created});
                db.Add(new WorkerVendorAssociationsRow{Id="assoc-"+w,WorkerId=w,VendorId=v,AssociationStatus="ACTIVE",StartDate=DateOnly.FromDateTime(created.UtcDateTime),CreatedAt=created});
            }
        }
        await db.SaveChangesAsync();
        for(int i=0;i<20;i++){
            var t=Portfolio[i];var org=t.dept/2;var pid=$"P{i:00}";var dept="dept"+t.dept;var lead=Alias(leads[org]);
            var start=DateOnly.FromDateTime(today.AddDays(-20).UtcDateTime);
            db.Add(new ProjectsRow{Id=pid,ProjectCode=$"IP-{t.city[..3].ToUpperInvariant()}-2026-{i+1:000}",ProjectName=t.name,Description="Demonstration · "+t.name+" in "+t.city,
                ProjectType="CIVIL",ClientName=Authorities[org],Region=t.city,State=t.state,District=t.city,PrimaryPincode=t.pin,StartDate=start,TargetEndDate=start.AddDays(t.days),
                Budget=t.budget*100000m,Status="ACTIVE",ProjectManagerId=lead,CreatedBy="nila",CreatedAt=created});
            db.Add(new ProjectManagerAssignmentsRow{Id="pm-"+pid,ProjectId=pid,ManagerId=lead,AssignedAt=created,AssignedBy="nila",Active=true});
            Grant(lead,dept,pid,"MANAGE","Planner");Grant(Alias(engineers[org]),dept,pid,"REVIEW","Inspector");Grant(Alias(supervisors[org]),dept,pid,"REVIEW","Supervisor");
            Grant(Alias(finance[org]),dept,pid,"FINANCE","Accounts");Grant(Alias(approvers[org]),dept,pid,"FINANCE","Approver");Grant(Alias(officers[org]),dept,pid,"MANAGE","Contract officer");
            int[] firms=i==0?[0,1,2,3,4]:[t.first,t.next];
            for(int k=0;k<firms.Length;k++){
                var j=firms[k];var vid=$"VEN-{j+1:0000}";var trade=Trades[j];
                db.Add(new ProjectVendorsRow{Id=pid+"-"+vid,ProjectId=pid,VendorId=vid,AssociatedBy="nila",AssociatedAt=created,AssociationStatus="ACTIVE"});
                Grant(Alias(Representatives[j]),"party-"+vid,pid,"SUBMIT","Contractor");
                db.Add(new SitePackage{Id=pid+"-K"+k,ProjectId=pid,VendorId=vid,DepartmentId=dept,Drawing=$"DWG-{pid}-{k+1} · Rev 1",Activity=Activities[trade],
                    Specification=Checks[trade],Amount=i==0?new[]{25,60,30,80,15}[k]*100000m:t.budget*(k==0?35000m:45000m)});
            }
            for(int s=1;s<=(i==1?2:6);s++){
                var zid=pid+"-A"+s;var lat=t.lat;var lon=t.lon+s*.0015-(i==0&&s==6?.0009:0);
                var z=new WorkZonesRow{Id=zid,ZoneCode=zid,ProjectId=pid,ZoneName="Segment A"+s,Pincode=t.pin,Locality=t.city+" utility corridor",District=t.city,State=t.state,
                    CenterLatitude=(decimal)lat,CenterLongitude=(decimal)lon,GeofenceRadiusMeters=45,Status="ACTIVE",CreatedBy=lead,CreatedAt=created,IsExclusiveLockEnabled=true,
                    BoundaryPolygonJson=JsonSerializer.Serialize(new[]{new[]{lon-.0003,lat-.0001},new[]{lon+.0003,lat-.0001},new[]{lon+.0003,lat+.0001},new[]{lon-.0003,lat+.0001},new[]{lon-.0003,lat-.0001}})};
                db.Add(z);
                for(int k=0;k<firms.Length;k++){
                    var id=zid+"-"+k;var from=today.AddDays(-10+16*k);
                    var item=new DispatchItem{Id=id,ZoneId=zid,PackageId=pid+"-K"+k,Quantity=s==1?40:60,From=from,Until=from.AddDays(16),
                        MapDigest=DispatchService.Map(z),PermitRef="DEMO-PASS-"+id,PermitFrom=today.AddDays(-16),PermitUntil=today.AddDays(i==0&&s==4?-1:80),
                        Booking=i==0&&s==5?null:"DEMO-SLOT-"+id};
                    db.Add(item);
                    db.Add(new SiteMilestone{ItemId=id,Due=from.AddDays(10),Check="Verify "+Checks[Trades[firms[k]]].ToLowerInvariant()});
                    db.Add(new SiteMilestone{ItemId=id,Due=item.Until,Check="Request independent clearance"});
                    if(k>0)db.Add(new StageGate{ItemId=id,PriorId=zid+"-"+(k-1)});
                }
            }
        }
        await db.SaveChangesAsync();
        var service=new DispatchService(db);await service.Load();
        foreach(var x in service.Items.Values.OrderBy(x=>x.Id)){
            var p=service.Packages[x.PackageId];var pid=p.ProjectId;var manager=service.Projects[pid].ProjectManagerId!;
            var crew=service.Vendors[p.VendorId].UserId!;
            var supervisor=service.Grants.Single(g=>g.ProjectId==pid&&g.Duty=="Supervisor").UserId;
            if(pid=="P01"&&p.Activity=="Excavation")continue;
            var at=today.AddDays(-14);int count=0;
            void Act(string who,string action,decimal quantity=0,string? note=null){
                var cmd=new FieldCommand(x.Id,x.Version,"init-"+x.Id+"-"+(++count),note,null,quantity,"Four-person "+p.Activity.ToLowerInvariant()+" team",Plant[Trades[Array.IndexOf(Names,service.Vendors[p.VendorId].CompanyName)]],
                    "LOT-"+x.Id,count%3==0?"Light rain":"Clear","Access inspection","Brief incoming lead on remaining length",30);
                var e=service.Apply(who,action,cmd,at,"demo-"+cmd.Operation);
                if(e.Status!=200)throw new InvalidOperationException(x.Id+" "+e.Detail);
                at=at.AddMinutes(45);
            }
            Act(manager,"assign");
            if(pid=="P01"||pid=="P00"&&x.Id.EndsWith("A6-0"))continue;
            Act(crew,"accept");
            if(!x.Id.EndsWith("-0")||pid=="P00"&&x.Id!="P00-A3-0")continue;
            at=today.AddDays(-9);Act(crew,"start");
            var supply=p.Activity switch {
                "Excavation"=>("Bedding sand", "m³",6m),"Pipeline installation"=>("Ductile iron pipe", "m",x.Quantity),
                "Road resurfacing"=>("Bituminous mix","kg",2400m),"Electrical works"=>("Insulated cable","m",x.Quantity),
                "Drainage construction"=>("Precast drain sections","units",12m),_=>("Graded aggregate","m³",8m)};
            service.Apply(crew,"receive",new FieldCommand(x.Id,x.Version,"delivery-"+x.Id,supply.Item1,Quantity:supply.Item3,
                Plant:supply.Item2,Batch:"LOT-"+x.Id),at,"receipt-"+x.Id);
            for(int day=0;day<4;day++){
                at=today.AddDays(-8+day).AddHours(8);
                Act(crew,"report",day+3);
                if(day==3&&x.Id.EndsWith("A2-0"))Act(supervisor,"return",0,"Recheck the chainage at the approach.");
                else if(day!=3||!x.Id.EndsWith("A3-0"))Act(supervisor,"confirm",0,"Crew log agrees with daily chainage.");
            }
        }
        db.Add(new SystemMetadataRow{Key="S06-demo-v1",Value=today.ToString("yyyy-MM-dd"),CreatedAt=DateTimeOffset.UtcNow});
        await db.SaveChangesAsync();await tx.CommitAsync();
        Console.WriteLine("Installed S06 demo, including "+service.Shifts.Count+" shift submissions.");
    }
}
