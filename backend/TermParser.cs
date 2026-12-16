using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;

public record ParsedClause(int Page,int Start,int End,string Description,string Title,string Category,string? MeasurementUnit,
    string? RequiredValue,string? PermittedTolerance,string? Rate,string? TestMethod,string Uncertainty,string VerificationMethod);
public record ParsedTerms(string Status,string ReasonCode,string Digest,int Revision,string Correlation,string ExtractorVersion,
    int TotalRequirementsExtracted,ParsedClause[] Requirements)
{
    public const string Unmatched="No supported clause was found. Supply the source page or send for manual review.";
    public const string Parser="terms-2.0";
    public const int Limit=524288;
    public static string Hash(byte[] bytes)=>Convert.ToHexStringLower(SHA256.HashData(bytes));
    public static string Utf8(byte[] bytes)=>new UTF8Encoding(false,true).GetString(bytes);
    static readonly JsonSerializerOptions Options=new(){PropertyNamingPolicy=JsonNamingPolicy.SnakeCaseLower};
    public static async Task<ParsedTerms> Extract(IHttpClientFactory clients,byte[] bytes,string name,int revision,string correlation){
        using var stop=new CancellationTokenSource(TimeSpan.FromSeconds(10));
        try{
            using var form=new MultipartFormDataContent();
            form.Add(new ByteArrayContent(bytes),"file",name);
            form.Add(new StringContent(revision.ToString()),"revision");
            form.Add(new StringContent(correlation),"correlation");
            using var client=clients.CreateClient("Vision");
            client.MaxResponseContentBufferSize=2_097_152;
            using var response=await client.PostAsync("/api/v1/intelligence/extract-contract-requirements",form,stop.Token);
            response.EnsureSuccessStatusCode();
            var r=await response.Content.ReadFromJsonAsync<ParsedTerms>(Options,stop.Token);
            if(r==null||r.Requirements==null||r.Revision!=revision||r.Digest!=Hash(bytes)||r.Correlation!=correlation||
                r.ExtractorVersion!=Parser||r.TotalRequirementsExtracted!=r.Requirements.Length||r.Requirements.Length>100||
                string.IsNullOrWhiteSpace(r.ReasonCode)||r.Status!=(r.Requirements.Length==0?"MANUAL_REVIEW":"SUCCESS"))
                throw new InvalidDataException();
            if(r.Requirements.Length>0){
                var mapping=Utf8(bytes);int previous=0;
                foreach(var c in r.Requirements){
                    if(c==null||c.Start<previous||c.End<=c.Start||c.End>mapping.Length||c.Description!=mapping[c.Start..c.End]||
                        c.Page!=mapping[..c.Start].Count(x=>x=='\f')+1||string.IsNullOrWhiteSpace(c.Title)||string.IsNullOrWhiteSpace(c.Uncertainty)||
                        c.Category is not ("BOQ" or "DENSITY" or "DIMENSIONAL" or "SAFETY_RULE")||
                        c.VerificationMethod is not ("PHYSICAL_MEASUREMENT" or "LAB_REPORT_VERIFICATION" or "ON_SITE_AUDIT")||
                        new[]{c.RequiredValue,c.PermittedTolerance,c.TestMethod}.Any(x=>x!=null&&!c.Description.Contains(x))||
                        c.Rate!=null&&!c.Description.Replace(",","").Contains("INR "+c.Rate+" per ",StringComparison.OrdinalIgnoreCase))
                        throw new InvalidDataException();
                    previous=c.End;
                }
            }
            return r;
        }catch(Exception e) when(e is HttpRequestException or OperationCanceledException or JsonException or InvalidDataException or DecoderFallbackException or NotSupportedException){
            throw new ApiFailure("Processing unavailable. Retry classification.",503,new{source="EXTRACTION_UNAVAILABLE"});
        }
    }
}
