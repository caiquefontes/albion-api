let arrayItens = [];

// Lista de cidades principais para análise
const cidadesPadrao = [
    "Caerleon",
    "Lymhurst",
    "Thetford",
    "Fort Sterling",
    "Martlock",
    "Bridgewatch"
];

let locais = cidadesPadrao.join(',');

// Carrega os itens
$.getJSON("./assets/res/items.json", function (data) {
    data.map(function (item) {
        try {
            let local = new Object();
            local.name = item.LocalizedNames.ptbr;
            local.value = item.UniqueName;
            arrayItens.push(local);
        } catch (error) {
            // Ignora itens sem tradução ptbr
        }
    });
});

$('#qualidade').select2({ minimumResultsForSearch: -1 });

function formatarPreco(valor) {
    if (!valor || valor === 0) return '-';
    return Number(valor).toLocaleString('pt-BR');
}

function formatarQuantidade(valor) {
    if (!valor || valor === 0) return '-';
    return Number(valor).toLocaleString('pt-BR');
}

function processar() {
    let qualidade = $("#qualidade").children("option:selected").val();

    $('#loading').show();
    $('#resultado').html('');
    $('#progresso').show();
    $('#barra-progresso').css('width', '0%').attr('aria-valuenow', 0);
    $('#texto-progresso').text('Preparando consultas...');

    // Filtra apenas itens que parecem ser comercializáveis (que começam com T1_, T2_, T3_, T4_, T5_, T6_, T7_, T8_ ou outros prefixos comuns)
    let itensComerciais = arrayItens.filter(function (item) {
        return /^T\d/.test(item.value) || /^ARTEFACT/.test(item.value) || /^RUNE/.test(item.value) || /^SOUL/.test(item.value) || /^RELIC/.test(item.value) || /^QUEST/.test(item.value) || /^SKILLBOOK/.test(item.value) || /^MOUNT/.test(item.value) || /^FURNITURE/.test(item.value) || /^CONSUMABLE/.test(item.value) || /^WEAPON/.test(item.value) || /^ARMOR/.test(item.value) || /^OFF_HAND/.test(item.value) || /^HEAD/.test(item.value) || /^CHEST/.test(item.value) || /^SHOES/.test(item.value) || /^CAPE/.test(item.value) || /^BAG/.test(item.value) || /^FOOD/.test(item.value) || /^POTION/.test(item.value) || /^VANITY/.test(item.value) || /^TOOL/.test(item.value) || /^MOUNT_SKIN/.test(item.value);
    });

    // Se o filtro for muito restritivo, usa todos os itens
    if (itensComerciais.length < 100) {
        itensComerciais = arrayItens;
    }

    let totalItens = itensComerciais.length;
    let BATCH_SIZE = 60; // Itens por requisição
    let batches = [];
    
    // Divide em lotes
    for (let i = 0; i < totalItens; i += BATCH_SIZE) {
        batches.push(itensComerciais.slice(i, i + BATCH_SIZE));
    }

    let totalBatches = batches.length;
    let batchesCompletos = 0;
    let todosResultados = [];

    function processarProximoBatch() {
        if (batchesCompletos >= totalBatches) {
            // Todos os lotes processados - montar resultado final
            finalizarResultado(todosResultados);
            return;
        }

        let batch = batches[batchesCompletos];
        let idsLote = batch.map(function (item) { return item.value; }).join(',');
        let nomeLote = batch[0].name + ' ... ' + batch[batch.length - 1].name;

        $('#texto-progresso').text('Consultando lote ' + (batchesCompletos + 1) + '/' + totalBatches + ': ' + nomeLote);

        let URLPrecos = "https://www.albion-online-data.com/api/v2/stats/prices/" + idsLote + "?locations=" + locais + "&qualities=" + qualidade;

        $.ajax({
            url: URLPrecos,
            success: function (result) {
                if (result && result.length > 0) {
                    // Agrupa por item_id
                    let dadosPorItem = {};

                    result.forEach(function (r) {
                        if (!dadosPorItem[r.item_id]) {
                            dadosPorItem[r.item_id] = [];
                        }
                        dadosPorItem[r.item_id].push(r);
                    });

                    // Para cada item no lote, encontra melhor compra e melhor venda
                    batch.forEach(function (item) {
                        let precos = dadosPorItem[item.value];
                        if (!precos) return;

                        let menorCompra = { cidade: '', valor: Infinity };
                        let maiorVenda = { cidade: '', valor: -Infinity };

                        precos.forEach(function (p) {
                            if (p.buy_price_min > 0 && p.buy_price_min < menorCompra.valor) {
                                menorCompra.cidade = p.city;
                                menorCompra.valor = p.buy_price_min;
                            }
                            if (p.sell_price_max > 0 && p.sell_price_max > maiorVenda.valor) {
                                maiorVenda.cidade = p.city;
                                maiorVenda.valor = p.sell_price_max;
                            }
                        });

                        if (menorCompra.valor !== Infinity && maiorVenda.valor !== -Infinity) {
                            let lucroUnit = maiorVenda.valor - menorCompra.valor;
                            // Margem = lucroUnit * 1 (sem quantidade ainda, já que não temos histórico)
                            todosResultados.push({
                                nome: item.name,
                                id: item.value,
                                cidadeCompra: menorCompra.cidade,
                                valorCompra: menorCompra.valor,
                                cidadeVenda: maiorVenda.cidade,
                                valorVenda: maiorVenda.valor,
                                lucroUnit: lucroUnit,
                                margem: lucroUnit // margem inicial sem qtd
                            });
                        }
                    });
                }

                batchesCompletos++;
                let percentual = Math.round((batchesCompletos / totalBatches) * 100);
                $('#barra-progresso').css('width', percentual + '%').attr('aria-valuenow', percentual);

                // Pequeno delay para não sobrecarregar a UI
                setTimeout(processarProximoBatch, 100);
            },
            error: function () {
                batchesCompletos++;
                let percentual = Math.round((batchesCompletos / totalBatches) * 100);
                $('#barra-progresso').css('width', percentual + '%').attr('aria-valuenow', percentual);
                setTimeout(processarProximoBatch, 100);
            }
        });
    }

    function finalizarResultado(resultados) {
        if (resultados.length === 0) {
            $('#loading').hide();
            $('#progresso').hide();
            $('#resultado').html('<div class="alert alert-warning">Nenhum resultado encontrado.</div>');
            return;
        }

        // Ordena por margem decrescente
        resultados.sort(function (a, b) {
            return b.margem - a.margem;
        });

        // Pega apenas os top 100 para não travar a página
        let topResultados = resultados.slice(0, 100);

        // Busca quantidades para os top 100
        buscarQuantidades(topResultados, qualidade);
    }

    function buscarQuantidades(resultados, qualidade) {
        $('#texto-progresso').text('Buscando quantidades para os melhores itens...');

        let ids = resultados.map(function (r) { return r.id; }).join(',');
        let URLHistory = "https://www.albion-online-data.com/api/v2/stats/history/" + ids + "?locations=" + locais + "&qualities=" + qualidade;

        $.ajax({
            url: URLHistory,
            success: function (historyResult) {
                // Agrupa histórico por item+cidade
                let histPorItem = {};
                if (historyResult) {
                    historyResult.forEach(function (h) {
                        let key = h.item_id + '|' + (h.location || h.city);
                        if (!histPorItem[key]) {
                            histPorItem[key] = 0;
                        }
                        if (h.data) {
                            h.data.forEach(function (d) {
                                if (d.item_count > 0) {
                                    histPorItem[key] += d.item_count;
                                }
                            });
                        }
                    });
                }

                // Atualiza quantidades e margem final
                resultados.forEach(function (r) {
                    let keyCompra = r.id + '|' + r.cidadeCompra;
                    let keyVenda = r.id + '|' + r.cidadeVenda;
                    r.qtdCompra = histPorItem[keyCompra] || 0;
                    r.qtdVenda = histPorItem[keyVenda] || 0;
                    let qtdMin = Math.min(r.qtdCompra, r.qtdVenda);
                    if (qtdMin > 0) {
                        r.margem = r.lucroUnit * qtdMin;
                    } else {
                        r.margem = r.lucroUnit; // margem base sem qtd
                    }
                });

                // Re-ordered by margem
                resultados.sort(function (a, b) {
                    return b.margem - a.margem;
                });

                montarTabela(resultados);
            },
            error: function () {
                // Mesmo sem histórico, mostra resultado
                montarTabela(resultados);
            }
        });
    }

    function montarTabela(resultados) {
        $('#loading').hide();
        $('#progresso').hide();

        if (resultados.length === 0) {
            $('#resultado').html('<div class="alert alert-warning">Nenhum resultado encontrado.</div>');
            return;
        }

        let html = '<div class="table-responsive">';
        html += '<table class="table table-striped table-bordered table-hover table-sm" id="tabela-flip">';
        html += '<thead class="thead-dark">' +
            '<tr>' +
            '<th>#</th>' +
            '<th>Item</th>' +
            '<th class="text-danger">Cidade Compra</th>' +
            '<th class="text-danger">Valor Compra</th>' +
            '<th class="text-info">Qtd Compra</th>' +
            '<th class="text-success">Cidade Venda</th>' +
            '<th class="text-success">Valor Venda</th>' +
            '<th class="text-info">Qtd Venda</th>' +
            '<th>Lucro Unit</th>' +
            '<th>Margem</th>' +
            '</tr>' +
            '</thead><tbody>';

        resultados.forEach(function (r, index) {
            let classeLucro = r.lucroUnit > 0 ? 'text-success' : 'text-danger';
            let classeMargem = r.margem > 0 ? 'text-success' : 'text-danger';

            html += '<tr>' +
                '<td>' + (index + 1) + '</td>' +
                '<td><strong>' + r.nome + '</strong></td>' +
                '<td class="text-danger">' + r.cidadeCompra + '</td>' +
                '<td class="text-danger">' + formatarPreco(r.valorCompra) + '</td>' +
                '<td class="text-info">' + formatarQuantidade(r.qtdCompra) + '</td>' +
                '<td class="text-success">' + r.cidadeVenda + '</td>' +
                '<td class="text-success">' + formatarPreco(r.valorVenda) + '</td>' +
                '<td class="text-info">' + formatarQuantidade(r.qtdVenda) + '</td>' +
                '<td class="' + classeLucro + '">' + formatarPreco(r.lucroUnit) + '</td>' +
                '<td class="' + classeMargem + '"><strong>' + formatarPreco(r.margem) + '</strong></td>' +
                '</tr>';
        });

        html += '</tbody></table></div>';
        $('#resultado').html(html);
    }

    // Inicia processamento dos lotes
    processarProximoBatch();
}