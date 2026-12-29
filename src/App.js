import { BrowserRouter, Routes, Route } from "react-router-dom";
import AlunadoForm from "./AlunadoForm";
import Dashboard from "./Dashboard";
import Privacidade from "./Privacidade";
import RomaneioPublico from "./RomaneioPublico";
import TransicaoComercial from "./TransicaoComercial";
import SolicitacaoCompra from "./SolicitacaoCompra";
import RetiradaEstoque from "./RetiradaEstoque";
import AcompanharSolicitacao from "./AcompanharSolicitacao";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<AlunadoForm />} />
        <Route path="/formulario" element={<AlunadoForm />} />
        <Route path="/r/:token" element={<RomaneioPublico />} />
        <Route path="/privacidade" element={<Privacidade />} />
        <Route path="/comercial" element={<TransicaoComercial />} />
        <Route path="/compras-vila-madalena" element={<SolicitacaoCompra />} />
        <Route path="/compras-vila-madalena/acompanhar" element={<AcompanharSolicitacao />} />
        <Route path="/retirada-estoque" element={<RetiradaEstoque />} />
        <Route path="/dashboard" element={<Dashboard />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;