/* Necromancer Defense sprite baker - tiny analytic ray tracer.
 * Reads a scene description (text) on stdin, writes a float32 G-buffer to stdout.
 * Projection: oblique parallel projection used by the game: a point (x,y,z) in game pixels
 * lands on screen at (x, y - C*z), C = cos(48 deg). Rays run along -(0,C,1).
 * Primitives are unit shapes in local space, placed by a 3x4 local->world matrix.
 *   0 box [-1,1]^3   1 cylinder r=1 z[-1,1]   2 sphere r=1   3 frustum r(-1)=1 r(1)=k
 *   4 wedge (box with z<=-x)   5 pyramid (|x|,|y| <= (1-z)/2)
 * flags: 1 visible to camera, 2 casts shadows, 4 belongs to the "layer" (turret) set.
 * Output per pixel (NCH floats): see CH_* below.
 * Build: gcc -O3 -march=native -o tracer tracer.c -lm
 */
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#ifdef _WIN32
#include <io.h>
#include <fcntl.h>
#endif
#include <stdint.h>

enum {CH_A,CH_MAT,CH_PRIM,CH_TX,CH_TY,CH_TZ,CH_TNX,CH_TNY,CH_TNZ,CH_NX,CH_NY,CH_NZ,CH_LX,CH_LY,CH_LZ,
      CH_SUN,CH_AO,CH_GSH,CH_GAO,CH_RSH,CH_DEPTH,NCH};

typedef struct {double m[12], inv[12], tex[12]; int type, mat, flags; double k; double bmin[3], bmax[3];} Prim;
static Prim *P; static int NP;
typedef struct {double bmin[3], bmax[3]; int left, right, start, count;} Node;
static Node *nodes; static int nn; static int *idx;

static void xf(const double *m, const double *p, double *o){ for(int i=0;i<3;i++) o[i]=m[i*4]*p[0]+m[i*4+1]*p[1]+m[i*4+2]*p[2]+m[i*4+3]; }
static void xv(const double *m, const double *v, double *o){ for(int i=0;i<3;i++) o[i]=m[i*4]*v[0]+m[i*4+1]*v[1]+m[i*4+2]*v[2]; }
static void inv34(const double *m, double *o){
  double a=m[0],b=m[1],c=m[2],d=m[4],e=m[5],f=m[6],g=m[8],h=m[9],i=m[10];
  double A=e*i-f*h,B=-(d*i-f*g),C=d*h-e*g,det=a*A+b*B+c*C; double id=1.0/det;
  double r[9]={A*id,-(b*i-c*h)*id,(b*f-c*e)*id,B*id,(a*i-c*g)*id,-(a*f-c*d)*id,C*id,-(a*h-b*g)*id,(a*e-b*d)*id};
  for(int y=0;y<3;y++){ for(int x=0;x<3;x++) o[y*4+x]=r[y*3+x]; o[y*4+3]=-(r[y*3]*m[3]+r[y*3+1]*m[7]+r[y*3+2]*m[11]); }
}
static void nrm(double *v){double l=sqrt(v[0]*v[0]+v[1]*v[1]+v[2]*v[2]); if(l>0){v[0]/=l;v[1]/=l;v[2]/=l;}}

/* convex polytope planes in local space: n.x <= d */
static const double PL_BOX[6][4]={{1,0,0,1},{-1,0,0,1},{0,1,0,1},{0,-1,0,1},{0,0,1,1},{0,0,-1,1}};
static const double PL_WEDGE[5][4]={{1,0,0,1},{-1,0,0,1},{0,1,0,1},{0,-1,0,1},{0,0,-1,1}}; /* + z+x<=0 */
static int poly(const double (*pl)[4], int n, int extra, const double *o, const double *d, double *t0, double *nout){
  double tn=-1e30, tf=1e30; double nn_[3]={0,0,0};
  double planes[8][4]; int np=n; for(int i=0;i<n;i++) memcpy(planes[i],pl[i],sizeof(double)*4);
  if(extra==1){ double s=1/sqrt(2.0); double q[4]={s,0,s,0}; memcpy(planes[np++],q,sizeof q); }
  if(extra==2){ /* pyramid: x + z/2 <= 1/2 etc, base z>=-1 */
    np=0; double q[5][4]={{1,0,.5,.5},{-1,0,.5,.5},{0,1,.5,.5},{0,-1,.5,.5},{0,0,-1,1}}; for(int i=0;i<5;i++){memcpy(planes[np++],q[i],sizeof(double)*4);} }
  for(int i=0;i<np;i++){
    double *q=planes[i]; double dn=q[0]*d[0]+q[1]*d[1]+q[2]*d[2]; double on=q[0]*o[0]+q[1]*o[1]+q[2]*o[2];
    if(fabs(dn)<1e-12){ if(on>q[3]) return 0; continue; }
    double t=(q[3]-on)/dn;
    if(dn<0){ if(t>tn){tn=t; nn_[0]=q[0];nn_[1]=q[1];nn_[2]=q[2];} } else { if(t<tf) tf=t; }
    if(tn>tf) return 0;
  }
  if(tf<1e-9) return 0;
  if(tn<1e-9) return 0; /* origin inside: ignore */
  *t0=tn; memcpy(nout,nn_,sizeof nn_); return 1;
}
static int quad_hit(int type, double k, const double *o, const double *d, double *tout, double *n){
  double best=1e30; int hit=0; double bn[3];
  if(type==2){ double b=o[0]*d[0]+o[1]*d[1]+o[2]*d[2], a=d[0]*d[0]+d[1]*d[1]+d[2]*d[2], c=o[0]*o[0]+o[1]*o[1]+o[2]*o[2]-1, D=b*b-a*c;
    if(D<0) return 0; double t=(-b-sqrt(D))/a; if(t<1e-9) return 0; *tout=t; for(int i=0;i<3;i++) n[i]=o[i]+d[i]*t; return 1; }
  /* cylinder / frustum side: x^2+y^2=(A+Bz)^2 */
  double A=1,B=0; if(type==3){A=(1+k)/2;B=(k-1)/2;}
  double a=d[0]*d[0]+d[1]*d[1]-B*B*d[2]*d[2];
  double b=o[0]*d[0]+o[1]*d[1]-B*d[2]*(A+B*o[2]);
  double c=o[0]*o[0]+o[1]*o[1]-(A+B*o[2])*(A+B*o[2]);
  if(fabs(a)>1e-12){ double D=b*b-a*c; if(D>=0){ double s=sqrt(D); double ts[2]={(-b-s)/a,(-b+s)/a};
      for(int i=0;i<2;i++){ double t=ts[i]; if(t<1e-9||t>=best) continue; double z=o[2]+d[2]*t; if(z<-1||z>1) continue; if(A+B*z<0) continue;
        best=t; hit=1; bn[0]=o[0]+d[0]*t; bn[1]=o[1]+d[1]*t; bn[2]=-(A+B*z)*B; } } }
  /* caps */
  for(int s=-1;s<=1;s+=2){ if(fabs(d[2])<1e-12) continue; double t=(s-o[2])/d[2]; if(t<1e-9||t>=best) continue;
    double x=o[0]+d[0]*t,y=o[1]+d[1]*t, r=A+B*s; if(x*x+y*y<=r*r){ best=t; hit=1; bn[0]=0;bn[1]=0;bn[2]=s; } }
  if(!hit) return 0; *tout=best; memcpy(n,bn,sizeof bn); return 1;
}
static int prim_hit(const Prim *p, const double *ro, const double *rd, double tmax, double *tout, double *nl, double *lp){
  double o[3],d[3]; xf(p->inv,ro,o); xv(p->inv,rd,d); double t; double n[3]; int h=0;
  switch(p->type){
    case 0: h=poly(PL_BOX,6,0,o,d,&t,n); break;
    case 4: h=poly(PL_WEDGE,5,1,o,d,&t,n); break;
    case 5: h=poly(PL_BOX,0,2,o,d,&t,n); break;
    default: h=quad_hit(p->type,p->k,o,d,&t,n);
  }
  if(!h||t>=tmax) return 0;
  *tout=t; if(nl) memcpy(nl,n,sizeof n); if(lp){ for(int i=0;i<3;i++) lp[i]=o[i]+d[i]*t; } return 1;
}
static int ray_box(const double *bmin,const double *bmax,const double *o,const double *invd,double tmax){
  double t0=0,t1=tmax; for(int i=0;i<3;i++){ double a=(bmin[i]-o[i])*invd[i], b=(bmax[i]-o[i])*invd[i]; if(a>b){double s=a;a=b;b=s;} if(a>t0)t0=a; if(b<t1)t1=b; if(t0>t1) return 0; } return 1; }
static int build(int start,int count){
  int id=nn++; Node *N=&nodes[id]; for(int i=0;i<3;i++){N->bmin[i]=1e30;N->bmax[i]=-1e30;}
  for(int j=start;j<start+count;j++){ Prim *p=&P[idx[j]]; for(int i=0;i<3;i++){ if(p->bmin[i]<N->bmin[i])N->bmin[i]=p->bmin[i]; if(p->bmax[i]>N->bmax[i])N->bmax[i]=p->bmax[i]; } }
  N->start=start;N->count=count;N->left=N->right=-1;
  if(count<=3) return id;
  int ax=0; double ext=-1; for(int i=0;i<3;i++){ double e=N->bmax[i]-N->bmin[i]; if(e>ext){ext=e;ax=i;} }
  /* sort by centroid along axis (insertion sort, small N) */
  for(int a=start+1;a<start+count;a++){ int v=idx[a]; double cv=P[v].bmin[ax]+P[v].bmax[ax]; int b=a-1;
    while(b>=start && P[idx[b]].bmin[ax]+P[idx[b]].bmax[ax]>cv){ idx[b+1]=idx[b]; b--; } idx[b+1]=v; }
  int h=count/2; int l=build(start,h); int r=build(start+h,count-h); nodes[id].left=l; nodes[id].right=r; nodes[id].count=0; return id;
}
/* closest hit; mask: required flags; returns prim index or -1 */
static int trace_x(const double *o,const double *d,int mask,int excl,double tmax,double *tout,double *nl,double *lp,int anyhit);
static int trace(const double *o,const double *d,int mask,double tmax,double *tout,double *nl,double *lp,int anyhit){ return trace_x(o,d,mask,0,tmax,tout,nl,lp,anyhit); }
static int trace_x(const double *o,const double *d,int mask,int excl,double tmax,double *tout,double *nl,double *lp,int anyhit){
  double invd[3]; for(int i=0;i<3;i++) invd[i]=1.0/(fabs(d[i])<1e-15?1e-15:d[i]);
  int stack[128]; int sp=0; stack[sp++]=0; int best=-1; double bt=tmax;
  while(sp){ Node *N=&nodes[stack[--sp]]; if(!ray_box(N->bmin,N->bmax,o,invd,bt)) continue;
    if(N->count){ for(int j=N->start;j<N->start+N->count;j++){ Prim *p=&P[idx[j]]; if((p->flags&mask)!=mask || (p->flags&excl)) continue; double t;
        if(prim_hit(p,o,d,bt,&t,anyhit?NULL:nl,anyhit?NULL:lp)){ bt=t; best=idx[j]; if(anyhit){*tout=t;return best;} } } }
    else { stack[sp++]=N->left; stack[sp++]=N->right; } }
  if(best>=0){ *tout=bt; if(!anyhit){ double t; prim_hit(&P[best],o,d,bt*1.0000001+1e-9,&t,nl,lp); } }
  return best;
}
static uint32_t rs=12345; static double rnd(){ rs^=rs<<13; rs^=rs>>17; rs^=rs<<5; return (rs&0xffffff)/16777216.0; }
static double sun[3]; static int AON=8; static double AOR=10;
static double ao_at(const double *p,const double *n,int mask){
  if(AON<=0) return 1; double t1[3],t2[3]; if(fabs(n[0])>.5){t1[0]=n[1];t1[1]=-n[0];t1[2]=0;} else {t1[0]=0;t1[1]=n[2];t1[2]=-n[1];} nrm(t1);
  t2[0]=n[1]*t1[2]-n[2]*t1[1]; t2[1]=n[2]*t1[0]-n[0]*t1[2]; t2[2]=n[0]*t1[1]-n[1]*t1[0];
  int occ=0; double o[3]; for(int i=0;i<3;i++) o[i]=p[i]+n[i]*0.05;
  for(int s=0;s<AON;s++){ double u=(s+rnd())/AON, v=rnd()*6.283185307; double r=sqrt(u), z=sqrt(1-u); double d[3];
    for(int i=0;i<3;i++) d[i]=t1[i]*r*cos(v)+t2[i]*r*sin(v)+n[i]*z; double t; if(trace(o,d,mask,AOR,&t,NULL,NULL,1)>=0) occ++; }
  return 1.0-(double)occ/AON;
}
static int shadowed_x(const double *p,const double *n,int mask,int excl){ double o[3]; for(int i=0;i<3;i++) o[i]=p[i]+n[i]*0.08+sun[i]*0.02; double t; return trace_x(o,sun,mask,excl,1e9,&t,NULL,NULL,1)>=0; }
static int shadowed(const double *p,const double *n,int mask){ return shadowed_x(p,n,mask,0); }

int main(){
#ifdef _WIN32
  _setmode(_fileno(stdout), _O_BINARY);
#endif
  int W,H; double px0,py0,pscale,C; int ground;
  if(scanf("%d %d %lf %lf %lf %lf",&W,&H,&px0,&py0,&pscale,&C)!=6) return 1;
  if(scanf("%lf %lf %lf",&sun[0],&sun[1],&sun[2])!=3) return 1; nrm(sun);
  if(scanf("%d %lf %d",&AON,&AOR,&ground)!=3) return 1;
  if(scanf("%d",&NP)!=1) return 1; P=calloc(NP>0?NP:1,sizeof(Prim)); idx=malloc(sizeof(int)*(NP>0?NP:1)); nodes=calloc(2*(NP>0?NP:1)+2,sizeof(Node));
  for(int i=0;i<NP;i++){ Prim *p=&P[i]; if(scanf("%d %d %d %lf",&p->type,&p->mat,&p->flags,&p->k)!=4) return 2;
    for(int j=0;j<12;j++) if(scanf("%lf",&p->m[j])!=1) return 3;
    for(int j=0;j<12;j++) if(scanf("%lf",&p->tex[j])!=1) return 4;
    inv34(p->m,p->inv); for(int a=0;a<3;a++){p->bmin[a]=1e30;p->bmax[a]=-1e30;}
    for(int c=0;c<8;c++){ double q[3]={c&1?1:-1,c&2?1:-1,c&4?1:-1},w[3]; xf(p->m,q,w); for(int a=0;a<3;a++){ if(w[a]<p->bmin[a])p->bmin[a]=w[a]; if(w[a]>p->bmax[a])p->bmax[a]=w[a]; } }
    for(int a=0;a<3;a++){p->bmin[a]-=1e-6;p->bmax[a]+=1e-6;} idx[i]=i; }
  if(NP>0) build(0,NP);
  int LAY=0; for(int k2=0;k2<NP;k2++) if(P[k2].flags&4) LAY=1;
  float *out=calloc((size_t)W*H*NCH,sizeof(float));
  double d[3]={0,-C,-1}; nrm(d); double ZTOP=1500;
  for(int j=0;j<H;j++) for(int i=0;i<W;i++){
    float *o=out+((size_t)j*W+i)*NCH; rs=(uint32_t)(i*73856093u ^ j*19349663u ^ 0x9e3779b9u); if(!rs) rs=1;
    double sx=px0+(i+.5)*pscale, sy=py0+(j+.5)*pscale; double ro[3]={sx, sy+C*ZTOP, ZTOP};
    o[CH_PRIM]=-1; o[CH_MAT]=-1; o[CH_GAO]=1;
    if(NP>0){
      double t,nl[3],lp[3]; int h=trace(ro,d,0,1e9,&t,nl,lp,0); /* nearest of everything (visible or receiver) */
      /* skip prims that are neither visible nor shadow receivers: flags==0 means ignore */
      if(h>=0 && !(P[h].flags&1)){
        /* hidden receiver (base geometry in a turret layer): is a visible prim behind it? */
        double t2,n2[3],l2[3]; int h2=trace(ro,d,1,1e9,&t2,n2,l2,0);
        if(h2>=0 && (P[h2].flags&4) && t2>t){ /* occluder in front of the layer: shade it as a visible pixel */
          o[CH_DEPTH]=-1; /* mark */
        } else {
          /* receiver: shadow cast by the layer */
          double p[3]; for(int a=0;a<3;a++) p[a]=ro[a]+d[a]*t; double nw[3]; double *iv=P[h].inv;
          for(int a=0;a<3;a++) nw[a]=iv[a]*nl[0]+iv[4+a]*nl[1]+iv[8+a]*nl[2]; nrm(nw);
          double lam=nw[0]*sun[0]+nw[1]*sun[1]+nw[2]*sun[2];
          if(lam>0 && shadowed(p,nw,2|4) && !shadowed_x(p,nw,2,4)) o[CH_RSH]=1;
          continue;
        }
      }
      if(h>=0){
        Prim *q=&P[h]; double p[3]; for(int a=0;a<3;a++) p[a]=ro[a]+d[a]*t;
        double nw[3]; double *iv=q->inv; for(int a=0;a<3;a++) nw[a]=iv[a]*nl[0]+iv[4+a]*nl[1]+iv[8+a]*nl[2]; nrm(nw);
        if(nw[0]*d[0]+nw[1]*d[1]+nw[2]*d[2]>0){ /* back face (inside) */ }
        double tp[3]; xf(q->tex,p,tp); double tn[3]; xv(q->tex,nw,tn); nrm(tn);
        double lam=nw[0]*sun[0]+nw[1]*sun[1]+nw[2]*sun[2]; double s=0; if(lam>0 && !shadowed(p,nw,2)) s=lam;
        double ao=ao_at(p,nw,2);
        if(ground){ /* ground also occludes AO */ }
        o[CH_A]=1; o[CH_MAT]=q->mat; o[CH_PRIM]=h; o[CH_TX]=tp[0];o[CH_TY]=tp[1];o[CH_TZ]=tp[2]; o[CH_TNX]=tn[0];o[CH_TNY]=tn[1];o[CH_TNZ]=tn[2];
        o[CH_NX]=nw[0];o[CH_NY]=nw[1];o[CH_NZ]=nw[2]; o[CH_LX]=lp[0];o[CH_LY]=lp[1];o[CH_LZ]=lp[2]; o[CH_SUN]=s; o[CH_AO]=ao; o[CH_DEPTH]=p[2];
        continue;
      }
    }
    if(ground){ /* ground plane z=0 */
      double t=(0-ro[2])/d[2]; double p[3]={ro[0]+d[0]*t,ro[1]+d[1]*t,0}; double n[3]={0,0,1};
      if(LAY){ o[CH_GSH]= (shadowed(p,n,2|4) && !shadowed_x(p,n,2,4)) ? 1:0; } else o[CH_GSH]=shadowed(p,n,2)?1:0;
      o[CH_GAO]=LAY?1:ao_at(p,n,2);
    }
  }
  fwrite(out,sizeof(float),(size_t)W*H*NCH,stdout); return 0;
}
